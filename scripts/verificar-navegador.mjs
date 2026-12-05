#!/usr/bin/env node
// Verificação no navegador (Chrome/Edge headless, sem dependências).
// Antes, em outro terminal: node scripts/servir.mjs 8080
// Uso: node scripts/verificar-navegador.mjs [url-base] [pasta-capturas]
// O que faz: capturas em 360 e 1280 px, requisições externas, peso, estouro lateral,
// erros e violações de CSP no console, formulário (com e sem JavaScript), foco pelo teclado e
// faixa de logos (sem lacuna em 375, 768, 1280 e 2560 px, pausa por botão, teclado e mouse,
// menos movimento, sem JavaScript, árvore de acessibilidade).
// Nenhuma mensagem é enviada: toda navegação para wa.me ou whatsapp.com é bloqueada e só registrada.

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const CONFIG = JSON.parse(readFileSync(new URL('../config.json', import.meta.url), 'utf8'));
const BASE = (process.argv[2] || 'http://127.0.0.1:8080').replace(/\/$/, '');
const CAPTURAS = resolve(process.argv[3] || 'capturas');
mkdirSync(CAPTURAS, { recursive: true });

const NAVEGADORES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
].filter(Boolean);
const navegador = NAVEGADORES.find((c) => existsSync(c));
if (!navegador) throw new Error('Chrome ou Edge não encontrado (defina CHROME_PATH).');

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const perfil = mkdtempSync(join(tmpdir(), 'verif-'));
const chrome = spawn(navegador, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--hide-scrollbars',
  '--remote-debugging-port=0', `--user-data-dir=${perfil}`, 'about:blank',
], { stdio: 'ignore' });

let portaArquivo = join(perfil, 'DevToolsActivePort');
for (let i = 0; i < 60 && !existsSync(portaArquivo); i++) await esperar(250);
const [porta, caminhoWs] = readFileSync(portaArquivo, 'utf8').trim().split('\n');
const ws = new WebSocket(`ws://127.0.0.1:${porta}${caminhoWs}`);
await new Promise((ok, erro) => { ws.onopen = ok; ws.onerror = erro; });

let proximoId = 1;
const pendentes = new Map();
const ouvintes = [];
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pendentes.has(msg.id)) {
    const { ok, erro } = pendentes.get(msg.id);
    pendentes.delete(msg.id);
    msg.error ? erro(new Error(`${msg.error.message}`)) : ok(msg.result);
  } else if (msg.method) {
    for (const f of ouvintes) f(msg);
  }
};
const enviar = (method, params = {}, sessionId) => new Promise((ok, erro) => {
  const id = proximoId++;
  const limite = setTimeout(() => { if (pendentes.delete(id)) erro(new Error(`sem resposta do navegador em 30 s: ${method}`)); }, 30000);
  pendentes.set(id, { ok: (v) => { clearTimeout(limite); ok(v); }, erro: (e) => { clearTimeout(limite); erro(e); } });
  ws.send(JSON.stringify({ id, method, params, sessionId }));
});

async function novaAba({ largura, altura, movel, semJs = false }) {
  const { targetId } = await enviar('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await enviar('Target.attachToTarget', { targetId, flatten: true });
  const s = (m, p) => enviar(m, p, sessionId);
  const registro = { requisicoes: [], bytes: 0, console: [], bloqueadas: [] };
  ouvintes.push(async (msg) => {
    if (msg.sessionId !== sessionId) return;
    const p = msg.params;
    if (msg.method === 'Network.requestWillBeSent') registro.requisicoes.push(p.request.url);
    if (msg.method === 'Network.loadingFinished') registro.bytes += p.encodedDataLength;
    if (msg.method === 'Log.entryAdded') registro.console.push(`${p.entry.level} ${p.entry.source}: ${p.entry.text}`);
    if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(p.type)) registro.console.push(`${p.type}: ${p.args.map((a) => a.value).join(' ')}`);
    if (msg.method === 'Runtime.exceptionThrown') registro.console.push(`exceção: ${p.exceptionDetails.text} ${p.exceptionDetails.exception?.description || ''} ${p.exceptionDetails.url || ''}:${p.exceptionDetails.lineNumber}`);
    if (msg.method === 'Fetch.requestPaused') {
      registro.bloqueadas.push(p.request.url);
      s('Fetch.failRequest', { requestId: p.requestId, errorReason: 'BlockedByClient' }).catch(() => {});
    }
  });
  await s('Page.enable');
  await s('Network.enable');
  await s('Network.setCacheDisabled', { cacheDisabled: true });
  await s('Log.enable');
  await s('Runtime.enable');
  await s('Fetch.enable', { patterns: [{ urlPattern: '*wa.me*' }, { urlPattern: '*whatsapp.com*' }] });
  await s('Emulation.setDeviceMetricsOverride', { width: largura, height: altura, deviceScaleFactor: 1, mobile: movel });
  if (semJs) await s('Emulation.setScriptExecutionDisabled', { value: true });
  const avaliar = async (expr) => {
    const r = await s('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description || '') + ' em ' + expr.slice(0, 80));
    return r.result.value;
  };
  const abrir = async (url) => {
    const carregou = new Promise((ok) => ouvintes.push((m) => m.sessionId === sessionId && m.method === 'Page.loadEventFired' && ok()));
    await s('Page.navigate', { url });
    await carregou;
    await esperar(1500); // animações de entrada
  };
  const capturar = async (arquivo, inteira = true) => {
    const { cssContentSize } = await s('Page.getLayoutMetrics');
    const params = { format: 'png', captureBeyondViewport: inteira };
    if (inteira) params.clip = { x: 0, y: 0, width: largura, height: Math.ceil(cssContentSize.height), scale: 1 };
    const { data } = await s('Page.captureScreenshot', params);
    writeFileSync(join(CAPTURAS, arquivo), Buffer.from(data, 'base64'));
  };
  const tecla = async (key, code, keyCode) => {
    await s('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode });
    await s('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode });
  };
  const fechar = () => enviar('Target.closeTarget', { targetId });
  return { s, registro, avaliar, abrir, capturar, tecla, fechar };
}

const resultado = { base: BASE, larguras: {}, formulario: {}, semJs: {}, teclado: {}, links: {} };
const externas = (lista) => lista.filter((u) => !u.startsWith(BASE) && !u.startsWith('data:') && !u.startsWith('about:'));

try {
  // 1. Larguras
  for (const [largura, altura, movel] of [[360, 740, true], [1280, 800, false]]) {
    const aba = await novaAba({ largura, altura, movel });
    await aba.s('Page.addScriptToEvaluateOnNewDocument', { source: `window.__cls = 0; window.__violacoes = [];
      new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
      document.addEventListener('securitypolicyviolation', (e) => window.__violacoes.push(e.violatedDirective + ' ' + e.blockedURI));` });
    await aba.abrir(`${BASE}/`);
    // Rola até o fim e volta, para carregar o que é preguiçoso (logo do rodapé).
    await aba.avaliar(`(async () => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, document.body.scrollHeight); await new Promise(r => setTimeout(r, 700)); document.querySelector('.sobre__foto').scrollIntoView(); await new Promise(r => setTimeout(r, 900)); scrollTo(0, 0); await new Promise(r => setTimeout(r, 300)); document.documentElement.style.scrollBehavior = ''; })()`);
    const medidas = await aba.avaliar(`({
      cls: Number(window.__cls.toFixed(4)),
      violacoesCsp: window.__violacoes,
      fonteMontserrat: [...document.fonts].filter(f => f.family.includes('Montserrat')).map(f => f.status),
      foraDasDuasFamilias: [...document.querySelectorAll('body *')].filter(e => !(e.tagName === 'INPUT' && e.type === 'hidden') && !/^"?(system-ui|Montserrat)/.test(getComputedStyle(e).fontFamily)).map(e => e.tagName + '.' + (e.getAttribute('class') || '') + ': ' + getComputedStyle(e).fontFamily.slice(0, 30)),
      familias: [...new Set([...document.querySelectorAll('body *')].map(e => getComputedStyle(e).fontFamily.split(',')[0].replace(/"/g, '')))],
      logos: [...document.querySelectorAll('img[src*="/img/marca/"]')].map(i => { const r = i.getBoundingClientRect(); return { src: i.getAttribute('src'), l: Math.round(r.width * 10) / 10, a: Math.round(r.height * 10) / 10, ok: i.complete && i.naturalWidth > 0 }; }),
      cabecalho: (() => { const m = document.querySelector('.marca').getBoundingClientRect(); const c = document.querySelector('.menu__contato').getBoundingClientRect(); const h = document.querySelector('.cabecalho').getBoundingClientRect(); return { folgaHorizontal: Math.round(c.left - m.right), alturaCabecalho: Math.round(h.height), direitaContato: Math.round(c.right) }; })(),
      textoEstourado: [...document.querySelectorAll('h1, h2, h3, h4, .botao, .templo__teto')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim().slice(0, 30)),
      cantos: [...new Set([...document.querySelectorAll('body *')].filter(e => parseFloat(getComputedStyle(e).borderTopLeftRadius) > 0).map(e => (e.getAttribute('class') || e.tagName) + ':' + getComputedStyle(e).borderTopLeftRadius))],
      estouroLateral: document.documentElement.scrollWidth > window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      altura: document.documentElement.scrollHeight,
      h1: document.querySelectorAll('h1').length,
      secoes: [...document.querySelectorAll('main > section')].map(s => s.id),
      alvosPequenos: [...document.querySelectorAll('a, button, summary, input, textarea')]
        .filter(e => e.offsetParent !== null && !e.closest('p:not(.acoes):not(.texto-legal__voltar), figcaption'))
        .map(e => { const r = e.getBoundingClientRect(); return { t: (e.textContent || e.id).trim().slice(0, 30), a: Math.round(r.height), l: Math.round(r.width) }; })
        .filter(x => x.a < 44 || x.l < 44),
      foto: (() => { const i = document.querySelector('.sobre__foto'); return { ok: i.complete && i.naturalWidth > 0, src: i.currentSrc.split('/').pop() }; })(),
      primeiraTela: (() => { const b = document.querySelector('[data-origem="topo"]').getBoundingClientRect(); return b.bottom <= window.innerHeight; })()
    })`);
    await aba.capturar(`pagina-${largura}.png`);
    await aba.capturar(`primeira-tela-${largura}.png`, false);
    resultado.larguras[largura] = {
      ...medidas,
      requisicoes: aba.registro.requisicoes.length,
      externas: externas(aba.registro.requisicoes),
      bytesTransferidos: aba.registro.bytes,
      console: aba.registro.console,
    };
    await aba.fechar();
  }

  // 2. Formulário com JavaScript
  {
    const aba = await novaAba({ largura: 360, altura: 740, movel: true });
    await aba.abrir(`${BASE}/`);
    await aba.avaliar(`document.getElementById('formulario').requestSubmit()`);
    await esperar(300);
    resultado.formulario.vazio = await aba.avaliar(`({
      erros: [...document.querySelectorAll('.campo__erro')].filter(e => !e.hidden).map(e => e.id + ': ' + e.textContent),
      invalidos: [...document.querySelectorAll('[aria-invalid="true"]')].map(e => e.id),
      foco: document.activeElement.id
    })`);
    resultado.formulario.bloqueadasAposVazio = [...aba.registro.bloqueadas];
    resultado.formulario.consoleAposVazio = [...aba.registro.console];
    resultado.formulario.urlAposVazio = await aba.avaliar('location.href');
    await aba.capturar('formulario-erros-360.png', false);
    const entrada = { nome: '  João   Conceição ', empresa: 'Ação & Cia <b>Ltda</b> {nome}', necessidade: 'Organizar o setor de compras\ne o estoque (50% manual) #urgente?' };
    await aba.avaliar(`(() => {
      const v = ${JSON.stringify(entrada)};
      document.getElementById('campo-nome').value = v.nome;
      document.getElementById('campo-empresa').value = v.empresa;
      document.getElementById('campo-necessidade').value = v.necessidade;
      document.getElementById('formulario').requestSubmit();
    })()`);
    for (let i = 0; i < 20 && !aba.registro.bloqueadas.length; i++) await esperar(150);
    const url = aba.registro.bloqueadas[0];
    resultado.formulario.urlBloqueada = url;
    resultado.formulario.textoDecodificado = url ? new URL(url).searchParams.get('text') : null;
    // Esperado = modelo de config.mensagens.formulario com os valores já limpos (espaços juntados), substituídos numa passada só.
    const limpos = { nome: 'João Conceição', empresa: 'Ação & Cia <b>Ltda</b> {nome}', necessidade: 'Organizar o setor de compras e o estoque (50% manual) #urgente?' };
    resultado.formulario.esperado = CONFIG.mensagens.formulario.replace(/\{(nome|empresa|necessidade)\}/g, (_, c) => limpos[c]);
    resultado.formulario.confere = resultado.formulario.textoDecodificado === resultado.formulario.esperado;
    resultado.formulario.console = aba.registro.console;
    await aba.fechar();
  }

  // 3. Sem JavaScript: o formulário cai na mensagem do botão final
  {
    const aba = await novaAba({ largura: 360, altura: 740, movel: true, semJs: true });
    await aba.abrir(`${BASE}/`);
    await aba.s('Runtime.evaluate', { expression: `document.querySelector('#formulario button[type=submit]').click()` });
    for (let i = 0; i < 20 && !aba.registro.bloqueadas.length; i++) await esperar(150);
    const url = aba.registro.bloqueadas[0];
    resultado.semJs.urlBloqueada = url;
    resultado.semJs.texto = url ? new URL(url).searchParams.get('text') : null;
    await aba.fechar();
  }

  // 4. Teclado: o primeiro Tab chega ao link "Pular para o conteúdo", visível
  {
    const aba = await novaAba({ largura: 1280, altura: 800, movel: false });
    await aba.abrir(`${BASE}/`);
    await aba.tecla('Tab', 'Tab', 9);
    resultado.teclado.primeiroFoco = await aba.avaliar(`(() => { const e = document.activeElement; const r = e.getBoundingClientRect(); return { classe: e.className, texto: e.textContent.trim(), visivel: r.top >= 0 && r.height > 0, contorno: getComputedStyle(e).outlineStyle }; })()`);
    await aba.capturar('foco-teclado-1280.png', false);
    // Tab por todos os controles: cada um precisa de contorno de foco visível.
    const semContorno = [], contornos = {};
    for (let i = 0; i < 60; i++) {
      const f = await aba.avaliar(`(() => { const e = document.activeElement; if (!e || e === document.body) return null; const c = getComputedStyle(e); return { nome: e.tagName + ' ' + (e.textContent || e.id).trim().slice(0, 30), origem: e.getAttribute('data-origem'), estilo: c.outlineStyle, largura: parseFloat(c.outlineWidth), cor: c.outlineColor, rodape: !!e.closest('.rodape'), coberto: e.closest('.cabecalho') ? false : e.getBoundingClientRect().top < document.querySelector('.cabecalho').getBoundingClientRect().bottom - 1 }; })()`);
      if (!f) break;
      if (f.estilo === 'none' || f.largura < 2) semContorno.push(f.nome);
      if (f.coberto && !f.nome.includes('Pular')) semContorno.push('coberto pelo cabeçalho: ' + f.nome);
      contornos[f.cor] = (contornos[f.cor] || 0) + 1;
      if (f.rodape) await aba.capturar('foco-rodape-1280.png', false);
      if (f.origem === 'final') await aba.capturar('foco-botao-1280.png', false);
      await aba.tecla('Tab', 'Tab', 9);
      await esperar(500);
    }
    resultado.teclado.semContorno = semContorno;
    resultado.teclado.coresDoContorno = contornos;
    const pergunta = await aba.avaliar(`(() => { const d = document.querySelector('.pergunta:not([open])'); d.querySelector('summary').click(); return d.open; })()`);
    resultado.teclado.perguntaAbre = pergunta;
    await aba.fechar();
  }

  // 5. Links e páginas internas
  {
    const aba = await novaAba({ largura: 1280, altura: 800, movel: false });
    await aba.abrir(`${BASE}/`);
    const links = await aba.avaliar(`[...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href'))`);
    const ids = await aba.avaliar(`[...document.querySelectorAll('[id]')].map(e => e.id)`);
    const internos = [...new Set(links.filter((h) => h.startsWith('/')))];
    const ancoras = [...new Set(links.filter((h) => h.startsWith('#')))];
    resultado.links.ancorasSemDestino = ancoras.filter((h) => !ids.includes(h.slice(1)));
    resultado.links.internos = {};
    for (const h of internos) {
      const r = await fetch(BASE + h.split('#')[0], { redirect: 'manual' });
      resultado.links.internos[h] = r.status;
    }
    resultado.links.whatsapp = links.filter((h) => h.startsWith('https://wa.me/')).map((h) => new URL(h).searchParams.get('text'));
    for (const pagina of ['/privacidade', '/404', '/nao-existe', '/privacidade.html', '/config.json', '/sitemap.xml', '/robots.txt', '/og.png', '/favicon.svg', '/favicon-32.png', '/apple-touch-icon.png', '/fontes/montserrat-latin-400-700.woff', '/img/marca/fundo-fluxo.svg', '/img/whatsapp.svg', '/img/foto-rafael-480.webp', '/img/foto-rafael-800.webp']) {
      const r = await fetch(BASE + pagina, { redirect: 'manual' });
      resultado.links.internos[pagina] = r.status + (r.headers.get('location') ? ' -> ' + r.headers.get('location') : '');
    }
    await aba.abrir(`${BASE}/privacidade`);
    await aba.capturar('privacidade-1280.png');
    resultado.links.consolePrivacidade = aba.registro.console;
    await aba.fechar();
  }

  // 6. Páginas internas em 360 e 1280 px
  resultado.outrasPaginas = {};
  for (const [pagina, nome] of [['/privacidade', 'privacidade'], ['/nao-existe', '404']]) {
    for (const [largura, altura, movel] of [[360, 740, true], [1280, 800, false]]) {
      const aba = await novaAba({ largura, altura, movel });
      await aba.abrir(`${BASE}${pagina}`);
      resultado.outrasPaginas[`${nome}-${largura}`] = {
        ...await aba.avaliar(`({ estouroLateral: document.documentElement.scrollWidth > window.innerWidth, fonte: document.fonts.check('700 20px Montserrat') })`),
        externas: externas(aba.registro.requisicoes),
        console: aba.registro.console.filter((c) => !(nome === '404' && c.includes('404'))),
      };
      await aba.capturar(`${nome}-${largura}.png`);
      await aba.fechar();
    }
  }

  // 7. Faixa de logos e exemplo de fluxo
  resultado.faixa = {};
  const estadoFaixa = (aba) => aba.avaliar(`(() => {
    const s = document.getElementById('logos'), t = s.querySelector('.logos__trilho'), j = s.querySelector('.logos__janela'), b = s.querySelector('.logos__pausa');
    const m = new DOMMatrix(getComputedStyle(t).transform);
    return { x: Math.round(m.m41 * 10) / 10, animacao: getComputedStyle(t).animationName, estado: getComputedStyle(t).animationPlayState,
      botaoVisivel: !!b && !b.hidden && b.offsetParent !== null, botaoTexto: b && b.textContent, copiasVisiveis: getComputedStyle(s.querySelector('.logos__copias')).display !== 'none',
      metadeTrilha: Math.round(t.getBoundingClientRect().width / 2), larguraJanela: Math.round(j.getBoundingClientRect().width) };
  })()`);
  const irParaFaixa = (aba) => aba.avaliar(`(async () => { document.documentElement.style.scrollBehavior = 'auto'; document.getElementById('logos').scrollIntoView({ block: 'center' });
    await Promise.race([Promise.all([...document.querySelectorAll('#logos img')].filter(i => i.offsetParent !== null).map(i => i.complete ? 0 : new Promise(r => { i.addEventListener('load', r); i.addEventListener('error', r); }))), new Promise(r => setTimeout(r, 4000))]);
    await new Promise(r => setTimeout(r, 300)); return [...new Set([...document.querySelectorAll('#logos img')].filter(i => i.offsetParent !== null && !(i.complete && i.naturalWidth > 0)).map(i => i.src))]; })()`);
  for (const [largura, altura, movel] of [[375, 812, true], [768, 1024, true], [1280, 800, false], [2560, 1440, false]]) {
    console.error(`faixa ${largura}`);
    const aba = await novaAba({ largura, altura, movel });
    await aba.abrir(`${BASE}/`);
    const naoCarregadas = await irParaFaixa(aba);
    const a = await estadoFaixa(aba);
    await esperar(1000);
    const b = await estadoFaixa(aba);
    // Faixa estática (decisão da v2: com poucos logos, fileira centrada, sem movimento e sem botão de pausa).
    // Os quatro logos precisam aparecer inteiros, dentro da tela, sem estouro lateral.
    const logosNaTela = await aba.avaliar(`(() => { const l = [...document.querySelectorAll('.logos__lista img')].map(i => { const r = i.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= innerWidth; }); return { n: l.length, todosDentro: l.every(Boolean), estouro: document.documentElement.scrollWidth > innerWidth }; })()`);
    const caixa = await aba.avaliar(`(() => { const r = document.getElementById('logos').getBoundingClientRect(); return { y: Math.round(r.top + scrollY), h: Math.round(r.height) }; })()`);
    const { data } = await aba.s('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: caixa.y, width: largura, height: caixa.h, scale: 1 } });
    writeFileSync(join(CAPTURAS, `faixa-${largura}.png`), Buffer.from(data, 'base64'));
    const exemplo = await aba.avaliar(`[...document.querySelectorAll('#fluxogramas svg.fluxo')].map(s => s.classList[1] + ':' + getComputedStyle(s).display)`);
    resultado.faixa[largura] = { naoCarregadas, logosNaTela, pxPorSegundo: Math.round(Math.abs(b.x - a.x)), ...b, exemplo };
    await aba.fechar();
  }
  {
    // Sem animação não há o que pausar (WCAG 2.2.2): o botão fica oculto. Aqui só a árvore de acessibilidade.
    const aba = await novaAba({ largura: 1280, altura: 800, movel: false });
    await aba.abrir(`${BASE}/`);
    await irParaFaixa(aba);
    const r = {};
    console.error('faixa: árvore de acessibilidade');
    // Leitor de tela: só os quatro logos da primeira sequência e um único desenho do exemplo.
    await aba.s('Accessibility.enable');
    const { nodes } = await aba.s('Accessibility.getFullAXTree');
    const imagens = nodes.filter((n) => !n.ignored && n.role?.value === 'image').map((n) => n.name?.value || '');
    r.imagensNaArvore = imagens;
    resultado.faixa.controle = r;
    await aba.fechar();
  }
  {
    const aba = await novaAba({ largura: 375, altura: 812, movel: true });
    console.error('faixa: menos movimento');
    await aba.s('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await aba.abrir(`${BASE}/`);
    await irParaFaixa(aba);
    const e = await estadoFaixa(aba);
    const dentro = await aba.avaliar(`[...document.querySelectorAll('.logos__lista img')].every(i => { const r = i.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.width > 0; })`);
    const caixa = await aba.avaliar(`(() => { const r = document.getElementById('logos').getBoundingClientRect(); return { y: Math.round(r.top + scrollY), h: Math.round(r.height) }; })()`);
    const { data } = await aba.s('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: caixa.y, width: 375, height: caixa.h, scale: 1 } });
    writeFileSync(join(CAPTURAS, 'faixa-menos-movimento-375.png'), Buffer.from(data, 'base64'));
    resultado.faixa.menosMovimento = { ...e, quatroLogosNaTela: dentro };
    await aba.fechar();
  }
  {
    console.error('faixa: sem JavaScript');
    const aba = await novaAba({ largura: 375, altura: 812, movel: true, semJs: true });
    await aba.abrir(`${BASE}/`);
    await irParaFaixa(aba).catch(() => null);
    const a = await estadoFaixa(aba);
    await esperar(1000);
    const b = await estadoFaixa(aba);
    resultado.faixa.semJavaScript = { rodando: a.x !== b.x, botaoVisivel: b.botaoVisivel, metadeTrilha: b.metadeTrilha };
    await aba.fechar();
  }
} finally {
  await enviar('Browser.close').catch(() => {});
  ws.close();
  chrome.kill();
  await esperar(1500);
  try {
    rmSync(perfil, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  } catch {
    console.warn(`Aviso: não foi possível apagar o perfil temporário ${perfil}`);
  }
}

// ---------------------------------------------------------------------------
// Alertas: cada regra abaixo tem um motivo. O verificador termina com código 1 se houver algum.
// ---------------------------------------------------------------------------
const alertas = [];
const alerta = (condicaoOk, texto) => { if (!condicaoOk) alertas.push(texto); };
for (const [largura, m] of Object.entries(resultado.larguras)) {
  const r = `${largura} px`;
  alerta(m.cls <= 0.1, `${r}: deslocamento de layout (CLS) ${m.cls}`);
  alerta(m.violacoesCsp.length === 0, `${r}: violações de CSP: ${m.violacoesCsp.join('; ')}`);
  alerta(m.externas.length === 0, `${r}: requisições externas: ${m.externas.join(', ')}`);
  alerta(m.console.length === 0, `${r}: mensagens no console: ${m.console.join(' | ')}`);
  alerta(!m.estouroLateral, `${r}: estouro lateral`);
  alerta(m.fonteMontserrat.length > 0 && m.fonteMontserrat.every((f) => f === 'loaded'), `${r}: fonte Montserrat não carregou`);
  alerta(m.foraDasDuasFamilias.length === 0, `${r}: elementos fora das duas famílias de fonte: ${m.foraDasDuasFamilias.join(', ')}`);
  alerta(m.textoEstourado.length === 0, `${r}: texto estourando a caixa: ${m.textoEstourado.join(', ')}`);
  alerta(m.h1 === 1, `${r}: ${m.h1} elementos h1 (deveria ser 1)`);
  alerta(m.alvosPequenos.length === 0, `${r}: alvos de toque menores que 44 px: ${m.alvosPequenos.map((x) => x.t).join(', ')}`);
  alerta(m.primeiraTela, `${r}: o botão do topo não cabe na primeira tela`);
  alerta(m.logos.every((l) => l.ok), `${r}: logo da marca não carregou`);
  alerta(m.foto.ok, `${r}: a foto do Sobre não carregou`);
}
const f = resultado.formulario;
alerta(f.vazio?.erros?.length === 3 && f.vazio.invalidos.length === 3, 'formulário vazio não mostrou os três erros');
alerta((f.bloqueadasAposVazio || []).length === 0, 'formulário vazio abriu o WhatsApp');
alerta(f.confere === true, `formulário: a mensagem montada difere do modelo de config.mensagens.formulario (recebida: ${f.textoDecodificado})`);
alerta((f.console || []).length === 0 && (f.consoleAposVazio || []).length === 0, 'formulário: mensagens no console');
alerta(resultado.semJs.texto === CONFIG.mensagens.final, 'sem JavaScript, o formulário não cai na mensagem do botão final');
const t = resultado.teclado;
alerta(t.primeiroFoco?.visivel && t.primeiroFoco.contorno !== 'none', 'o primeiro Tab não chega ao link "Pular para o conteúdo" visível');
alerta((t.semContorno || []).length === 0, `controles sem contorno de foco: ${(t.semContorno || []).join(', ')}`);
alerta(t.perguntaAbre === true, 'uma pergunta fechada não abre ao clicar no resumo');
const l = resultado.links;
alerta(l.ancorasSemDestino.length === 0, `âncoras sem destino: ${l.ancorasSemDestino.join(', ')}`);
const esperadoStatus = { '/nao-existe': '404', '/privacidade.html': '308 -> /privacidade' };
for (const [caminho, status] of Object.entries(l.internos)) alerta(status === (esperadoStatus[caminho] || '200'), `link interno ${caminho}: ${status}`);
const mensagens = new Set(Object.entries(CONFIG.mensagens).filter(([k]) => k !== 'formulario').map(([, v]) => v));
alerta(l.whatsapp.length >= 5 && l.whatsapp.every((m) => mensagens.has(m)), 'algum botão do WhatsApp não usa uma mensagem do config.json');
for (const [k, m] of ['topo', 'impacto', 'fluxogramas', 'final', 'fixo'].map((k) => [k, CONFIG.mensagens[k]])) alerta(l.whatsapp.includes(m), `nenhum link do WhatsApp com a mensagem "${k}"`);
alerta(l.consolePrivacidade.length === 0, 'privacidade: mensagens no console');
for (const [nome, o] of Object.entries(resultado.outrasPaginas)) alerta(!o.estouroLateral && o.externas.length === 0 && o.console.length === 0 && o.fonte, `${nome}: estouro, requisição externa, console ou fonte`);
// Faixa de logos: estática por decisão da v2 (4 logos, fileira centrada, sem movimento e sem botão de pausa).
for (const [largura, fx] of Object.entries(resultado.faixa).filter(([k]) => /^\d+$/.test(k))) {
  alerta(fx.naoCarregadas.length === 0, `faixa ${largura}: logos não carregaram: ${fx.naoCarregadas.join(', ')}`);
  alerta(fx.logosNaTela.n === 4 && fx.logosNaTela.todosDentro && !fx.logosNaTela.estouro, `faixa ${largura}: os quatro logos não cabem inteiros na tela`);
  alerta(fx.animacao === 'none' && fx.pxPorSegundo === 0 && !fx.botaoVisivel && !fx.copiasVisiveis, `faixa ${largura}: deveria estar estática, sem botão e sem cópias`);
}
const imgs = resultado.faixa.controle?.imagensNaArvore || [];
alerta(CONFIG.logos.filter((x) => x.autorizado).every((x) => imgs.some((n) => n.includes(x.nome))), 'árvore de acessibilidade: falta algum logo autorizado');
alerta(resultado.faixa.menosMovimento?.quatroLogosNaTela === true && resultado.faixa.semJavaScript?.rodando === false, 'faixa com menos movimento ou sem JavaScript não ficou parada com os quatro logos');
resultado.alertas = alertas;

writeFileSync(join(CAPTURAS, 'resultado-verificacao.json'), JSON.stringify(resultado, null, 2));
console.log(JSON.stringify(resultado, null, 2));
console.error(alertas.length ? `\nALERTAS (${alertas.length}):\n- ${alertas.join('\n- ')}` : '\nALERTAS: nenhum.');
process.exitCode = alertas.length ? 1 : 0;
