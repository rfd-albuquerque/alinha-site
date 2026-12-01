#!/usr/bin/env node
// Verifica no navegador as três animações da missão 06 (Chrome headless próprio, perfil temporário).
// Antes, em outro terminal: node scripts/servir.mjs 8080
// Uso: node scripts/verificar-animacoes.mjs [url-base] [pasta-capturas]
// Cobre: topo em ciclo (pausa pelo botão, por aba oculta e fora da tela), linha do método (CSS nativo e reserva),
// exemplo montado uma vez e "Ver de novo", movimento reduzido, teclado e ausência de erros no console.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const BASE = (process.argv[2] || 'http://127.0.0.1:8080').replace(/\/$/, '');
const CAPTURAS = process.argv[3] ? resolve(process.argv[3]) : null;
if (CAPTURAS) mkdirSync(CAPTURAS, { recursive: true });
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const navegador = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].filter(Boolean).find((c) => existsSync(c));
if (!navegador) throw new Error('Chrome ou Edge não encontrado (defina CHROME_PATH).');

const perfil = mkdtempSync(join(tmpdir(), 'anim06-'));
const chrome = spawn(navegador, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--remote-debugging-port=0', `--user-data-dir=${perfil}`, 'about:blank'], { stdio: 'ignore' });
const resultados = [];
const confere = (ok, nome, detalhe = '') => { resultados.push({ ok: Boolean(ok), nome, detalhe }); console.log(`${ok ? 'OK   ' : 'FALHA'}  ${nome}${detalhe ? ` (${detalhe})` : ''}`); };

try {
  const portaArquivo = join(perfil, 'DevToolsActivePort');
  for (let i = 0; i < 80 && !existsSync(portaArquivo); i++) await esperar(250);
  const [porta, caminhoWs] = readFileSync(portaArquivo, 'utf8').trim().split('\n');
  const ws = new WebSocket(`ws://127.0.0.1:${porta}${caminhoWs}`);
  await new Promise((ok, erro) => { ws.onopen = ok; ws.onerror = erro; });
  let id = 1;
  const pend = new Map();
  const ouvintes = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.erro(new Error(m.error.message)) : p.ok(m.result); } else if (m.method) ouvintes.forEach((f) => f(m));
  };
  const enviar = (method, params = {}, sessionId) => new Promise((ok, erro) => { const i = id++; pend.set(i, { ok, erro }); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });

  async function aba({ largura = 1440, altura = 900, movel = false, reduzido = false, semNativo = false } = {}) {
    const { targetId } = await enviar('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await enviar('Target.attachToTarget', { targetId, flatten: true });
    const s = (m, p) => enviar(m, p, sessionId);
    const console_ = [];
    ouvintes.push((m) => {
      if (m.sessionId !== sessionId) return;
      if (m.method === 'Runtime.exceptionThrown') console_.push(`exceção: ${m.params.exceptionDetails.text} ${m.params.exceptionDetails.exception?.description || ''}`);
      if (m.method === 'Log.entryAdded' && ['error', 'warning'].includes(m.params.entry.level)) console_.push(`${m.params.entry.level}: ${m.params.entry.text}`);
    });
    await s('Page.enable'); await s('Runtime.enable'); await s('Log.enable');
    await s('Emulation.setDeviceMetricsOverride', { width: largura, height: altura, deviceScaleFactor: 1, mobile: movel });
    await s('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reduzido ? 'reduce' : 'no-preference' }] });
    if (semNativo) await s('Page.addScriptToEvaluateOnNewDocument', { source: "const o = CSS.supports.bind(CSS); CSS.supports = (...a) => (String(a[0]).includes('animation-timeline') ? false : o(...a));" });
    await s('Page.navigate', { url: `${BASE}/` });
    await esperar(1500);
    const av = async (expr) => { const r = await s('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
    const rolar = (y) => av(`(async () => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, ${y}); await new Promise(r => setTimeout(r, 400)); return scrollY; })()`);
    const topoDe = (sel) => av(`Math.round(document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect().top + scrollY)`);
    const foto = async (nome) => { if (!CAPTURAS) return; const { data } = await s('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(CAPTURAS, nome), Buffer.from(data, 'base64')); };
    const fechar = () => enviar('Target.closeTarget', { targetId });
    return { s, av, rolar, topoDe, foto, fechar, console_ };
  }
  const op = (sel) => `parseFloat(getComputedStyle(document.querySelector(${JSON.stringify(sel)})).opacity)`;

  // ---------- 1) Topo em ciclo ----------
  {
    const a = await aba();
    confere(await a.av(`document.querySelector('.desenho').classList.contains('desenho--vivo')`), 'topo: classe desenho--vivo ligada');
    confere(await a.av(`!document.querySelector('.desenho__pausa').hidden`), 'topo: botão Pausar animação visível');
    const t0 = await a.av(`document.querySelector('.desenho').getAnimations({ subtree: true }).length`);
    confere(t0 >= 8, 'topo: animações CSS rodando', `${t0} animações`);
    const ciclo = await a.av(`document.querySelector('.est-7').getAnimations()[0].effect.getComputedTiming().duration`);
    confere(ciclo === 12000, 'topo: ciclo de 12 s', `${ciclo} ms`);
    // Estado final por volta de 7 s da animação, e retorno suave perto de 12 s.
    await a.av(`(() => { for (const an of document.querySelector('.desenho').getAnimations({ subtree: true })) { an.pause(); an.currentTime = 7000; } })()`);
    const fim = await a.av(`${op('.est-7')} + ${op('.est-1')}`);
    confere(fim === 2, 'topo: aos 7 s o desenho está completo (sistema e fluxo visíveis)');
    await a.av(`(() => { for (const an of document.querySelector('.desenho').getAnimations({ subtree: true })) { an.currentTime = 11999; } })()`);
    const seam = await a.av(op('.est-7'));
    confere(seam < 0.01, 'topo: no fim do ciclo o fluxo sumiu, igual ao início (sem salto)', `opacidade ${seam}`);
    // As chamadas manuais acima anulam o animation-play-state do CSS: recarrega para testar os controles de verdade.
    await a.s('Page.reload');
    await esperar(1500);
    // Botão: pausa e retoma.
    await a.av(`document.querySelector('.desenho__pausa').focus()`);
    await a.s('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
    await a.s('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await esperar(300);
    confere(await a.av(`document.querySelector('.desenho').classList.contains('desenho--pausado') && document.querySelector('.desenho__pausa').textContent === 'Retomar animação'`), 'topo: Enter no botão pausa e troca o rótulo para Retomar animação');
    const parado = await a.av(`document.querySelector('.est-7').getAnimations()[0].playState`);
    confere(parado === 'paused', 'topo: animações em pausa', parado);
    await a.av(`document.querySelector('.desenho__pausa').click()`);
    await esperar(200);
    confere(await a.av(`document.querySelector('.est-7').getAnimations()[0].playState`) === 'running', 'topo: clique retoma');
    // Fora da tela.
    await a.rolar(2500);
    await esperar(300);
    confere(await a.av(`document.querySelector('.desenho').classList.contains('desenho--pausado')`), 'topo: sai da tela e pausa (IntersectionObserver)');
    await a.rolar(0);
    await esperar(300);
    confere(await a.av(`!document.querySelector('.desenho').classList.contains('desenho--pausado')`), 'topo: volta à tela e retoma');
    // Aba oculta.
    await a.av(`Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'))`);
    confere(await a.av(`document.querySelector('.desenho').classList.contains('desenho--pausado')`), 'topo: aba oculta pausa (visibilitychange)');
    await a.av(`Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange'))`);
    confere(await a.av(`!document.querySelector('.desenho').classList.contains('desenho--pausado')`), 'topo: aba visível retoma');
    confere(a.console_.length === 0, 'topo: sem erros no console', a.console_.join(' | '));
    await a.fechar();
  }

  // ---------- 2) Linha do método (CSS nativo) e reserva ----------
  for (const modo of ['nativo', 'reserva']) {
    const a = await aba({ semNativo: modo === 'reserva' });
    const cls = await a.av(`document.querySelector('.linha-tempo').className`);
    confere(cls.includes('linha-tempo--viva') && cls.includes(modo === 'nativo' ? 'linha-tempo--nativa' : 'linha-tempo--observada'), `linha (${modo}): classes certas`, cls);
    const ultima = `document.querySelector('.fase--4 .fase__progresso')`;
    const escala = `(() => { const m = getComputedStyle(${ultima}).transform; return m === 'none' ? 1 : new DOMMatrix(m).d; })()`;
    const topoMetodo = await a.topoDe('#metodo');
    await a.rolar(topoMetodo - 100);
    await esperar(800);
    const noInicio = await a.av(escala);
    confere(noInicio < 0.05, `linha (${modo}): no começo da seção a última fase ainda está vazia`, noInicio.toFixed(2));
    const fimMetodo = await a.av(`Math.round(document.querySelector('#metodo').getBoundingClientRect().bottom + scrollY)`);
    await a.rolar(fimMetodo - 500);
    await esperar(900);
    const noFim = await a.av(escala);
    confere(noFim > 0.9, `linha (${modo}): no fim a linha está completa`, noFim.toFixed(2));
    const meio = Math.round((topoMetodo + fimMetodo) / 2 - 300);
    await a.rolar(meio);
    await esperar(900);
    const f1 = await a.av(`(() => { const m = getComputedStyle(document.querySelector('.fase--1 .fase__progresso')).transform; return m === 'none' ? 1 : new DOMMatrix(m).d; })()`);
    const f4 = await a.av(escala);
    confere(f1 > 0.5 && f4 < 0.5, `linha (${modo}): no meio da seção as primeiras fases avançaram e a última não`, `fase 1 = ${f1.toFixed(2)}, fase 4 = ${f4.toFixed(2)}`);
    await a.foto(`linha-${modo}-meio.png`);
    await a.rolar(topoMetodo - 100);
    await esperar(900);
    const volta = await a.av(escala);
    confere(volta < 0.1, `linha (${modo}): rolando para trás a linha recua`, volta.toFixed(2));
    const textos = await a.av(`[...document.querySelectorAll('.etapa__corpo, .etapa__corpo p, .etapa__titulo')].every((e) => getComputedStyle(e).opacity === '1' && getComputedStyle(e).visibility === 'visible')`);
    confere(textos, `linha (${modo}): textos das etapas sempre visíveis`);
    confere(a.console_.length === 0, `linha (${modo}): sem erros no console`, a.console_.join(' | '));
    await a.fechar();
  }

  // ---------- 3) Exemplo de fluxo ----------
  for (const [nome, cfg] of [['horizontal (1440 px)', { largura: 1440 }], ['vertical (390 px)', { largura: 390, altura: 844, movel: true }]]) {
    const a = await aba(cfg);
    const tipo = cfg.largura >= 1152 ? 'horizontal' : 'vertical';
    const painel = '.exemplo__painel';
    confere(await a.av(`document.querySelector('${painel}').classList.contains('exemplo--armado')`), `exemplo ${nome}: armado antes de entrar na tela`);
    confere(await a.av(`document.querySelector('.exemplo__repetir').hidden`), `exemplo ${nome}: botão Ver de novo oculto antes de montar`);
    const completo = `[...document.querySelectorAll('.fluxo--${tipo} .x')].every((e) => getComputedStyle(e).opacity === '1')`;
    confere(!(await a.av(completo)), `exemplo ${nome}: antes de entrar na tela os elementos estão ocultos`);
    const y = await a.topoDe(painel);
    await a.rolar(y - 80);
    await esperar(1000);
    confere(await a.av(`document.querySelector('${painel}').classList.contains('exemplo--rodando')`), `exemplo ${nome}: monta ao entrar na tela`);
    const meio = await a.av(`[...document.querySelectorAll('.fluxo--${tipo} .x')].filter((e) => getComputedStyle(e).opacity === '1').length`);
    const total = await a.av(`document.querySelectorAll('.fluxo--${tipo} .x').length`);
    confere(meio > 0 && meio < total, `exemplo ${nome}: a 1 s a montagem está em andamento`, `${meio} de ${total} elementos`);
    await a.foto(`exemplo-${tipo}-montando.png`);
    await esperar(7200);
    confere(await a.av(completo), `exemplo ${nome}: em até 8 s todos os elementos ficam visíveis`);
    confere(await a.av(`[...document.querySelectorAll('.fluxo--${tipo} .f-ligacao')].every((e) => getComputedStyle(e).strokeDashoffset === '0px' || getComputedStyle(e).strokeDashoffset === '0')`), `exemplo ${nome}: todas as linhas totalmente traçadas`);
    confere(await a.av(`!document.querySelector('.exemplo__repetir').hidden`), `exemplo ${nome}: botão Ver de novo aparece`);
    await a.foto(`exemplo-${tipo}-completo.png`);
    await a.av(`document.querySelector('.exemplo__repetir').click()`);
    await esperar(500);
    const recomeco = await a.av(`[...document.querySelectorAll('.fluxo--${tipo} .x')].filter((e) => getComputedStyle(e).opacity === '1').length`);
    confere(recomeco < total, `exemplo ${nome}: Ver de novo repete a montagem`, `${recomeco} de ${total} aos 0,5 s`);
    await esperar(7200);
    confere(await a.av(completo), `exemplo ${nome}: depois de repetir, tudo visível de novo`);
    confere(a.console_.length === 0, `exemplo ${nome}: sem erros no console`, a.console_.join(' | '));
    await a.fechar();
  }

  // ---------- 4) Movimento reduzido ----------
  {
    const a = await aba({ reduzido: true });
    confere(await a.av(`!document.querySelector('.desenho').classList.contains('desenho--vivo') && document.querySelector('.desenho__pausa').hidden`), 'reduzido: topo parado, sem classe viva e sem botão');
    confere(await a.av(`document.querySelector('.desenho').getAnimations({ subtree: true }).length === 0`), 'reduzido: nenhuma animação no topo');
    confere(await a.av(`${op('.est-7')} === 1 && ${op('.est-1')} === 1`), 'reduzido: topo no estado final');
    confere(await a.av(`!document.querySelector('.linha-tempo').className.includes('viva')`), 'reduzido: linha do método completa e estática');
    const escala = await a.av(`new DOMMatrix(getComputedStyle(document.querySelector('.fase--4')).transform === 'none' ? 'none' : 'none').a`);
    confere(await a.av(`getComputedStyle(document.querySelector('.fase--4'), '::before').backgroundColor !== 'rgba(0, 0, 0, 0)'`), 'reduzido: trilho em cor cheia', String(escala));
    confere(await a.av(`!document.querySelector('.exemplo__painel').className.includes('exemplo--')`), 'reduzido: exemplo sem classes de animação');
    confere(await a.av(`[...document.querySelectorAll('.fluxo--horizontal .x')].every((e) => getComputedStyle(e).opacity === '1') && document.querySelector('.exemplo__repetir').hidden`), 'reduzido: exemplo completo, sem botão Ver de novo');
    // Ligar o movimento depois: as animações assumem sem recarregar.
    await a.s('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    await esperar(600);
    confere(await a.av(`document.querySelector('.desenho').classList.contains('desenho--vivo') && !document.querySelector('.desenho__pausa').hidden`), 'reduzido: ao desligar a preferência, o topo passa a animar');
    await a.s('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await esperar(600);
    confere(await a.av(`!document.querySelector('.desenho').classList.contains('desenho--vivo')`), 'reduzido: ao ligar a preferência, o topo para');
    confere(a.console_.length === 0, 'reduzido: sem erros no console', a.console_.join(' | '));
    await a.fechar();
  }

  // ---------- 5) Sem JavaScript ----------
  {
    const a = await aba();
    await a.s('Emulation.setScriptExecutionDisabled', { value: true });
    await a.s('Page.reload');
    await esperar(1500);
    confere(await a.av(`!document.querySelector('.desenho').classList.contains('desenho--vivo') && document.querySelector('.desenho__pausa').hidden`), 'sem JS: topo parado, botão oculto');
    confere(await a.av(`${op('.est-7')} === 1 && ${op('.est-1')} === 1 && [...document.querySelectorAll('.est')].every((e) => e.getAnimations().length === 0)`), 'sem JS: topo no estado final, sem ciclo (só o pulso de entrada de uma vez)');
    confere(await a.av(`!document.querySelector('.linha-tempo').className.includes('viva')`), 'sem JS: linha do método completa');
    confere(await a.av(`[...document.querySelectorAll('.x')].every((e) => getComputedStyle(e).opacity === '1') && document.querySelector('.exemplo__repetir').hidden`), 'sem JS: exemplo completo e sem botão');
    await a.fechar();
  }
  ws.close();
} finally {
  chrome.kill();
  await esperar(500);
  try { rmSync(perfil, { recursive: true, force: true }); } catch { /* perfil ainda em uso */ }
}
const falhas = resultados.filter((r) => !r.ok);
console.log(`\n${resultados.length - falhas.length} de ${resultados.length} verificações passaram.`);
process.exit(falhas.length ? 1 : 0);
