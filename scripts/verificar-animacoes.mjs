#!/usr/bin/env node
// Verifica no navegador as três animações da missão 06 (Chrome headless próprio, perfil temporário).
// Antes, em outro terminal: node scripts/servir.mjs 8080
// Uso: node scripts/verificar-animacoes.mjs [url-base] [pasta-capturas]
// Cobre: topo em ciclo (pausa pelo botão, por aba oculta e fora da tela), linha do método (CSS nativo e reserva),
// fluxogramas montados em sequência e "Rever as entregas", quebra do H1, emenda com o rodapé, movimento reduzido, teclado e ausência de erros no console.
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
    // A seção ficou curta (CRO): em vez de um ponto fixo no meio, amostra o percurso. A linha tem de avançar sem voltar
    // e passar por um valor intermediário (nem vazia, nem completa) em algum ponto.
    const percurso = [];
    for (let k = 1; k <= 10; k++) {
      await a.rolar(Math.round(topoMetodo - 100 + ((fimMetodo - 500) - (topoMetodo - 100)) * (k / 10)));
      await esperar(350);
      percurso.push(await a.av(escala));
    }
    const cresce = percurso.every((v, i) => i === 0 || v >= percurso[i - 1] - 0.02);
    confere(cresce && (modo === 'reserva' || percurso.some((v) => v > 0.05 && v < 0.95)), `linha (${modo}): ao rolar a última fase avança aos poucos, sem recuar`, percurso.map((v) => v.toFixed(2)).join(' '));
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

  // ---------- 3) Fluxogramas (processo atual e aprovado) ----------
  for (const [nome, cfg] of [['horizontal (1440 px)', { largura: 1440 }], ['vertical (390 px)', { largura: 390, altura: 844, movel: true }]]) {
    const a = await aba(cfg);
    const tipo = cfg.largura >= 1152 ? 'horizontal' : 'vertical';
    const painel = '.exemplo__painel';
    confere(await a.av(`document.querySelector('${painel}').classList.contains('exemplo--armado')`), `exemplo ${nome}: armado antes de entrar na tela`);
    confere(await a.av(`document.querySelector('.exemplo__repetir').hidden`), `exemplo ${nome}: botão Rever as entregas oculto antes de montar`);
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
    const duracao = await a.av(`Math.max(...document.querySelector('${painel}').getAnimations({ subtree: true }).map((an) => an.effect.getComputedTiming().endTime))`);
    confere(duracao <= 5000, `exemplo ${nome}: a montagem inteira termina em até 5 s (WCAG 2.2.2)`, `${Math.round(duracao)} ms`);
    await esperar(7200);
    confere(await a.av(completo), `exemplo ${nome}: em até 8 s todos os elementos ficam visíveis`);
    confere(await a.av(`[...document.querySelectorAll('.fluxo--${tipo} .f-ligacao')].every((e) => getComputedStyle(e).strokeDashoffset === '0px' || getComputedStyle(e).strokeDashoffset === '0')`), `exemplo ${nome}: todas as linhas totalmente traçadas`);
    confere(await a.av(`!document.querySelector('.exemplo__repetir').hidden`), `exemplo ${nome}: botão Rever as entregas aparece`);
    await a.foto(`exemplo-${tipo}-completo.png`);
    await a.av(`document.querySelector('.exemplo__repetir').click()`);
    await esperar(500);
    const recomeco = await a.av(`[...document.querySelectorAll('.fluxo--${tipo} .x')].filter((e) => getComputedStyle(e).opacity === '1').length`);
    confere(recomeco < total, `exemplo ${nome}: Rever as entregas repete a montagem`, `${recomeco} de ${total} aos 0,5 s`);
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
    confere(await a.av(`[...document.querySelectorAll('.fluxo--horizontal .x')].every((e) => getComputedStyle(e).opacity === '1') && document.querySelector('.exemplo__repetir').hidden`), 'reduzido: exemplo completo, sem botão Rever as entregas');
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
  // ---------- 6) Robustez nas seis larguras ----------
  for (const [largura, altura, movel] of [[360, 780, true], [390, 844, true], [768, 1024, true], [1024, 768, false], [1440, 900, false], [1920, 1080, false]]) {
    const a = await aba({ largura, altura, movel });
    const rot = `${largura} px`;
    confere(await a.av(`document.documentElement.scrollWidth <= innerWidth`), `${rot}: sem rolagem lateral`);
    // Rolagem rápida, em saltos, para baixo e para trás.
    await a.av(`(async () => { document.documentElement.style.scrollBehavior = 'auto'; const h = document.documentElement.scrollHeight; for (let i = 0; i < 24; i++) { scrollTo(0, Math.random() * h); await new Promise(r => setTimeout(r, 40)); } scrollTo(0, h); await new Promise(r => setTimeout(r, 50)); scrollTo(0, 0); await new Promise(r => setTimeout(r, 50)); scrollTo(0, h); })()`);
    await esperar(1500);
    const progresso = await a.av(`[...document.querySelectorAll('.fase__progresso')].map((e) => { const m = getComputedStyle(e).transform; return m === 'none' ? 1 : new DOMMatrix(m).d; })`);
    await a.rolar(await a.topoDe('#metodo') - 120);
    await esperar(1200);
    const tudoZero = await a.av(`[...document.querySelectorAll('.fase__progresso')].map((e) => { const m = getComputedStyle(e).transform; return m === 'none' ? 1 : new DOMMatrix(m).d; })`);
    // Telas altas (1920 x 1080): a seção cabe inteira na janela e a linha já chega completa ao topo; não há o que recuar.
    // Nas demais, a linha da última fase tem de ter recuado.
    // Em janela alta parte da última fase já fica acima da linha de leitura (60% da tela): basta ter recuado de verdade.
    const recuou = tudoZero[tudoZero.length - 1] < 0.5;
    const completaPorqueCabe = tudoZero.every((n) => n > 0.9) && await a.av(`document.querySelector('#metodo').getBoundingClientRect().height + 120 <= innerHeight`);
    confere(recuou || completaPorqueCabe, `${rot}: rolagem rápida e de volta: a linha da última fase recua (ou já está completa, se a seção cabe na janela)`, tudoZero.map((n) => n.toFixed(2)).join(' / '));
    confere(progresso.length === 4, `${rot}: quatro trechos de progresso`, progresso.map((n) => n.toFixed(2)).join(' / '));
    // Exemplo termina completo depois de rolagem rápida.
    const y = await a.topoDe('.exemplo__painel');
    await a.rolar(y - 60);
    await esperar(7800);
    const visivel = largura >= 1152 ? 'horizontal' : 'vertical';
    confere(await a.av(`[...document.querySelectorAll('.fluxo--${visivel} .x')].every((e) => getComputedStyle(e).opacity === '1')`), `${rot}: exemplo completo (${visivel})`);
    confere(await a.av(`[...document.querySelectorAll('.fluxo--${visivel === 'horizontal' ? 'vertical' : 'horizontal'}')].every((e) => getComputedStyle(e).display === 'none')`), `${rot}: uma versão de cada desenho no leitor de tela`);
    // Teclado: Tab por toda a página, cada foco com contorno visível e dentro da tela.
    await a.rolar(0);
    await a.av(`document.activeElement && document.activeElement.blur(); scrollTo(0, 0)`);
    const focos = [];
    for (let i = 0; i < 70; i++) {
      await a.s('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
      await a.s('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
      focos.push(await a.av(`(() => { const e = document.activeElement; if (!e || e === document.body) return null; const c = getComputedStyle(e); const r = e.getBoundingClientRect(); return { n: e.className || e.tagName, o: c.outlineStyle, w: c.outlineWidth, alvo: Math.round(r.height), vis: r.width > 0 }; })()`));
    }
    const reais = focos.filter(Boolean);
    const semContorno = reais.filter((f) => f.o === 'none' || parseFloat(f.w) < 2);
    confere(reais.length > 25 && semContorno.length === 0, `${rot}: Tab percorre ${reais.length} controles, todos com contorno visível`, semContorno.map((f) => f.n).join(', '));
    // A faixa de logos é estática (decisão da v2): não tem botão de pausa. Os outros dois controles seguem.
    confere(reais.some((f) => String(f.n).includes('desenho__pausa')) && reais.some((f) => String(f.n).includes('exemplo__repetir')), `${rot}: os controles de animação (pausar o topo e repetir o exemplo) recebem foco pelo teclado`);
    // Rodapé (item 4): link do WhatsApp com glifo, botão de privacidade, alvo e foco.
    const rod = await a.av(`(() => { const w = document.querySelector('.rodape__whatsapp'); const q = document.querySelector('.rodape__privacidade'); const s = document.querySelector('.rodape__slogan'); const img = w.querySelector('img'); const r = q.getBoundingClientRect(); return { href: w.href.startsWith('https://wa.me/5581991239087?text='), negrito: getComputedStyle(w.querySelector('strong')).fontWeight, icone: img.complete && img.naturalWidth > 0, alvoW: Math.round(w.getBoundingClientRect().height), alvoP: Math.round(r.height), sublinhado: getComputedStyle(q).textDecorationLine, raio: getComputedStyle(q).borderRadius, slogan: getComputedStyle(s).color + ' ' + getComputedStyle(s).fontWeight + ' ' + getComputedStyle(s).fontStyle }; })()`);
    confere(rod.href && rod.icone && Number(rod.negrito) >= 700 && rod.alvoW >= 24 && rod.alvoP >= 24 && rod.sublinhado === 'none' && rod.raio === '6px', `${rot}: rodapé com link wa.me, glifo carregado, número em negrito e botão de privacidade de 6 px`, JSON.stringify(rod));
    confere(rod.slogan.startsWith('rgb(242, 183, 49) 700 normal'), `${rot}: slogan em Sol, negrito, sem itálico`, rod.slogan);
    // Item 0: nenhuma linha do desenho visível cruza um rótulo de raia.
    const raias = await a.av(`(() => { const svg = document.querySelector('.quadro--aprovado .fluxo--${largura >= 1152 ? 'horizontal' : 'vertical'}'); const out = []; const caixa = (e) => e.getBoundingClientRect(); for (const t of svg.querySelectorAll('.f-raia-nome')) { const b = caixa(t); for (const l of svg.querySelectorAll('.f-ligacao')) { const c = caixa(l); if (c.right > b.left && c.left < b.right && c.bottom > b.top && c.top < b.bottom) { const pts = []; const len = l.getTotalLength(); for (let i = 0; i <= len; i += 2) { const p = l.getPointAtLength(i); const m = svg.getScreenCTM(); pts.push({ x: p.x * m.a + m.e, y: p.y * m.d + m.f }); } if (pts.some((p) => p.x > b.left && p.x < b.right && p.y > b.top && p.y < b.bottom)) out.push(t.textContent); } } } return out; })()`);
    confere(raias.length === 0, `${rot}: nenhuma linha atravessa o rótulo das raias`, raias.join(', '));
    // Impacto: citação com link seguro. Rodapé: uma cor só, sem faixa nem linha, igual ao fim do degradê do fechamento.
    const fim = await a.av(`(() => { const f = document.querySelector('.rodape'); const x = document.querySelector('.rodape__faixa'); const c = document.querySelector('.final'); const l = document.querySelector('#impacto .citacao__fonte a'); const d = getComputedStyle(document.querySelector('.rodape__direitos')); return { rodape: getComputedStyle(f).backgroundColor, faixa: getComputedStyle(x).backgroundColor, linha: getComputedStyle(c).borderBottomWidth + ' ' + getComputedStyle(f).borderTopWidth + ' ' + d.borderTopStyle, vao: Math.round(f.getBoundingClientRect().top - c.getBoundingClientRect().bottom), degrade: getComputedStyle(c).backgroundImage.includes('rgb(26, 16, 36) 100%'), link: l.target === '_blank' && l.rel === 'noopener noreferrer' }; })()`);
    confere(fim.rodape === 'rgb(26, 16, 36)' && fim.faixa === 'rgba(0, 0, 0, 0)' && fim.linha === '0px 0px none' && fim.vao === 0 && fim.degrade, `${rot}: rodapé inteiro na ameixa mais escura, emendado ao fechamento sem linha nem faixa`, JSON.stringify(fim));
    confere(fim.link, `${rot}: link da matéria abre em nova aba com noopener noreferrer`);
    // Foco visível no link da matéria (fundo claro): contraste de 3:1 do contorno com o fundo. Espera tracejada. Ordem do texto aprovado.
    const rev = await a.av(`(() => { const l = document.querySelector('#impacto .citacao__fonte a'); l.focus({ focusVisible: true }); const cor = (c) => c.match(/[0-9.]+/g).slice(0, 3).map(Number); const lum = (c) => { const [r, g, b] = cor(c).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }; const x = lum(getComputedStyle(l).outlineColor), y = lum(getComputedStyle(document.querySelector('#impacto')).backgroundColor); l.blur(); const topo = (q) => document.querySelector(q).getBoundingClientRect().top; return { razao: (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05), traco: [...document.querySelectorAll('.quadro--atual .f-tarefa--espera')].map((e) => getComputedStyle(e).strokeDasharray), ordem: topo('#impacto-titulo') < topo('#impacto .citacao') && (innerWidth >= 960 || topo('#impacto .citacao') < topo('#impacto .sinais')) }; })()`);
    confere(rev.razao >= 3, `${rot}: contorno de foco do link da matéria com 3:1 sobre o fundo`, rev.razao.toFixed(2));
    confere(rev.traco.length >= 2 && rev.traco.every((t) => t !== 'none'), `${rot}: a espera do processo atual fica tracejada`, JSON.stringify(rev.traco));
    confere(rev.ordem, `${rot}: título, citação e itens na ordem do texto aprovado`);
    // H1 longo: dentro da coluna, sem palavra sozinha na última linha e com um número de linhas razoável.
    const h1 = await a.av(`(() => { const h = document.querySelector('#topo-titulo'); const linhas = new Map(); const w = document.createTreeWalker(h, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { for (const m of n.textContent.matchAll(/\\S+/g)) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); const y = Math.round(r.getBoundingClientRect().top / 8); if (!linhas.has(y)) linhas.set(y, []); linhas.get(y).push(m[0]); } } return { linhas: [...linhas.values()].map((v) => v.join(' ')), cabe: h.scrollWidth <= h.clientWidth + 1, px: getComputedStyle(h).fontSize, botaoNaPrimeiraTela: Math.round(document.querySelector('[data-origem="topo"]').getBoundingClientRect().bottom + scrollY) }; })()`);
    const ultimaLinha = h1.linhas[h1.linhas.length - 1].split(' ').length;
    confere(h1.cabe && ultimaLinha >= 2 && h1.linhas.length <= 6, `${rot}: H1 em ${h1.linhas.length} linhas de ${h1.px}, sem palavra órfã`, h1.linhas.join(' | '));
    confere(h1.botaoNaPrimeiraTela <= altura, `${rot}: o botão do topo cabe na primeira tela`, `termina em ${h1.botaoNaPrimeiraTela} px, janela de ${altura} px`);
    await a.rolar(0);
    await a.foto(`topo-${largura}.png`);
    await a.rolar(await a.av(`document.documentElement.scrollHeight`));
    await esperar(600);
    await a.foto(`rodape-${largura}.png`);
    // Perguntas: Enter abre e fecha.
    const abertasAntes = await a.av(`document.querySelectorAll('.pergunta[open]').length`);
    await a.av(`document.querySelector('.pergunta:not([open]) summary').focus()`);
    await a.s('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
    await a.s('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    confere(await a.av(`document.querySelectorAll('.pergunta[open]').length`) === abertasAntes + 1, `${rot}: pergunta fechada abre com Enter`);
    // Menu: âncoras levam à seção.
    const ancoras = await a.av(`[...document.querySelectorAll('.menu__lista a')].filter((l) => l.getBoundingClientRect().width > 0).map((l) => l.getAttribute('href'))`);
    confere(ancoras.includes('#contato') && (largura < 768 || ancoras.length === 5), // Serviços, Método, Sobre, Dúvidas e o botão Contato
       `${rot}: menu com ${ancoras.length} link(s) visíveis`, ancoras.join(' '));
    confere(a.console_.length === 0, `${rot}: sem erros no console`, a.console_.join(' | '));
    await a.fechar();
  }
  // Redimensionar a janela, com tudo carregado.
  {
    const a = await aba({ largura: 1440, altura: 900 });
    for (const [l, h, m] of [[390, 844, true], [1024, 768, false], [1920, 1080, false], [360, 780, true], [1440, 900, false]]) {
      await a.s('Emulation.setDeviceMetricsOverride', { width: l, height: h, deviceScaleFactor: 1, mobile: m });
      await esperar(500);
      confere(await a.av(`document.documentElement.scrollWidth <= innerWidth`), `redimensionar para ${l} px: sem rolagem lateral`);
    }
    confere(await a.av(`getComputedStyle(document.querySelector('.fluxo--horizontal')).display === 'block'`), 'redimensionar: de volta a 1440 px, mostra o desenho horizontal');
    confere(a.console_.length === 0, 'redimensionar: sem erros no console', a.console_.join(' | '));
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
