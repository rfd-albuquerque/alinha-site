#!/usr/bin/env node
// Gera os fundos BPMN de img/marca/ (missão 06). Uso: node scripts/gerar-fundos.mjs
// Quatro máscaras em preto opaco (a cor vem do CSS, em css/marca.css e css/estilo.css):
//   fundo-bpmn.svg e fundo-bpmn-movel.svg                 estrutura: raias, eventos, atividades, gateways e fluxos
//   fundo-bpmn-caminho.svg e fundo-bpmn-caminho-movel.svg  só o caminho principal, que recebe a cor de destaque
// Linguagem BPMN: círculo fino = início, círculo grosso = fim, retângulo de cantos arredondados = atividade,
// losango = gateway, linha contínua = fluxo, tracejada = troca de mensagens. Traços retos (sem pontas arredondadas).
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DESTINO = join(dirname(fileURLToPath(import.meta.url)), '..', 'img', 'marca');
mkdirSync(DESTINO, { recursive: true });

const N = (v) => Math.round(v * 10) / 10;
const circulo = (cx, cy, r, w = 3) => `<circle cx="${cx}" cy="${cy}" r="${r}" stroke-width="${w}"/>`;
const atividade = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="16"/><path d="M${x + 20} ${y + h / 2 - 8}h${N(w * 0.55)}M${x + 20} ${y + h / 2 + 10}h${N(w * 0.35)}"/>`;
const losango = (cx, cy, s, marca = 'x') => `<path d="M${cx} ${cy - s}L${cx + s} ${cy}L${cx} ${cy + s}L${cx - s} ${cy}z"/>` + (marca === 'x'
  ? `<path d="M${cx - 14} ${cy - 14}L${cx + 14} ${cy + 14}M${cx + 14} ${cy - 14}L${cx - 14} ${cy + 14}"/>`
  : `<circle cx="${cx}" cy="${cy}" r="14"/>`);
// Ponta de seta cheia; (x, y) é a ponta. c = comprimento.
const seta = (x, y, dir, c = 16) => {
  const m = c / 2;
  return { r: `M${x} ${y}l${-c} ${-m}v${c}z`, l: `M${x} ${y}l${c} ${-m}v${c}z`, u: `M${x} ${y}l${-m} ${c}h${c}z`, d: `M${x} ${y}l${-m} ${-c}h${c}z` }[dir];
};
const svg = (largura, altura, estrutura, setas, tracejado = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${largura} ${altura}"><g fill="none" stroke="#000" stroke-width="3" stroke-linecap="butt" stroke-linejoin="miter">${estrutura}${tracejado ? `<path stroke-dasharray="12 9" d="${tracejado}"/>` : ''}</g><path fill="#000" d="${setas}"/></svg>\n`;
const caminhoSvg = (largura, altura, linhas, setas) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${largura} ${altura}"><path fill="none" stroke="#000" stroke-width="5" stroke-linecap="butt" d="${linhas}"/><path fill="#000" d="${setas}"/></svg>\n`;

// ---------- Largo (telas a partir de 48 rem): 1200 x 720 ----------
const largo = {
  estrutura:
    `<rect x="10" y="10" width="1180" height="700"/><path d="M10 250H1190M10 480H1190M64 10V710"/>` +
    circulo(130, 130, 26) + atividade(210, 90, 170, 80) + losango(470, 130, 44) + atividade(560, 90, 170, 80) +
    atividade(800, 90, 170, 80) + losango(1060, 130, 44, 'o') + circulo(1148, 130, 22, 8) +
    atividade(420, 325, 170, 80) + atividade(680, 325, 170, 80) +
    atividade(210, 555, 170, 80) + circulo(470, 595, 22) + circulo(470, 595, 16) + atividade(560, 555, 170, 80) +
    `<path d="M470 174V317M590 365H672M850 365H885V178M380 595H440M492 595H552M730 595H1060V182"/>`,
  setas: [seta(470, 325, 'd'), seta(680, 365, 'r'), seta(885, 170, 'u'), seta(448, 595, 'r'), seta(560, 595, 'r'), seta(1060, 174, 'u'), seta(295, 555, 'd')].join(''),
  tracejado: 'M295 170V547',
  caminho: 'M156 130H202M380 130H418M514 130H552M730 130H792M970 130H1008M1104 130H1118',
  caminhoSetas: [seta(210, 130, 'r', 20), seta(426, 130, 'r', 20), seta(560, 130, 'r', 20), seta(800, 130, 'r', 20), seta(1016, 130, 'r', 20), seta(1126, 130, 'r', 20)].join(''),
};
// ---------- Estreito (celular): 480 x 700, fluxo na vertical ----------
const estreito = {
  estrutura:
    `<rect x="10" y="10" width="460" height="680"/><path d="M250 10V690"/>` +
    circulo(130, 100, 24) + atividade(50, 170, 160, 76) + losango(130, 330, 42) + atividade(50, 420, 160, 76) +
    circulo(130, 610, 22, 8) + atividade(280, 288, 160, 76) + atividade(280, 420, 160, 76) +
    `<path d="M172 330H272M360 288V208H218M360 496V610H160"/>`,
  setas: [seta(280, 330, 'r'), seta(210, 208, 'l'), seta(152, 610, 'l'), seta(280, 458, 'r')].join(''),
  tracejado: 'M210 458H272',
  caminho: 'M130 124V154M130 246V272M130 372V404M130 496V566',
  caminhoSetas: [seta(130, 170, 'd', 20), seta(130, 288, 'd', 20), seta(130, 420, 'd', 20), seta(130, 588, 'd', 20)].join(''),
};

// ---------- Fluxo aberto (topo e pilares): sem moldura, entra e sai pelas bordas ----------
// Raias são só linhas que atravessam a largura toda; o fluxo principal entra pela borda, segue por várias etapas
// e sai cortado. `espelho` inverte o desenho na horizontal (pilares: o fluxo nasce na borda direita e caminha para dentro).
function fluxoAberto({ L, A, espelho, construtor }) {
  const X = (x) => (espelho ? L - x : x);
  const dir = (d) => (espelho ? { r: 'l', l: 'r', u: 'u', d: 'd' }[d] : d);
  const ct = (cx, cy, r, w = 2.5) => circulo(X(cx), cy, r, w);
  const at = (x, y, w, h) => atividade(espelho ? L - x - w : x, y, w, h);
  const lo = (cx, cy, s, m) => losango(X(cx), cy, s, m);
  const poli = (pts) => 'M' + pts.map(([x, y]) => `${X(x)} ${y}`).join('L');
  const st = (x, y, d, c = 16) => seta(X(x), y, dir(d), c);
  return construtor({ ct, at, lo, poli, st, L, A });
}

const topoLargo = (espelho) => fluxoAberto({ L: 2000, A: 1000, espelho, construtor: ({ ct, at, lo, poli, st, L, A }) => {
  const y = 290;
  const estrutura = `<path d="M0 150H${L}M0 430H${L}M0 710H${L}M0 990H${L}"/>` +
    at(110, y - 45, 190, 90) + lo(400, y, 50, 'x') + at(500, y - 45, 190, 90) + at(780, y - 45, 190, 90) +
    ct(1070, y, 24) + ct(1070, y, 18) + lo(1170, y, 50, 'o') + at(1280, y - 45, 190, 90) + at(1560, y - 45, 190, 90) +
    at(470, 525, 190, 90) + at(760, 525, 190, 90) + at(1000, 805, 190, 90) + at(1280, 805, 190, 90) + ct(1620, 850, 22, 7) +
    at(780, 30, 190, 80) +
    `<path d="${poli([[400, 340], [400, 570], [470, 570]])}M${poli([[660, 570], [760, 570]]).slice(1)}M${poli([[855, 525], [855, 335]]).slice(1)}M${poli([[1170, 340], [1170, 805]]).slice(1)}M${poli([[1190, 850], [1280, 850]]).slice(1)}M${poli([[1470, 850], [1598, 850]]).slice(1)}M${poli([[1655, 335], [1655, 1000]]).slice(1)}M${poli([[250, 0], [250, 245]]).slice(1)}"/>`;
  const setas = [st(470, 570, 'r'), st(760, 570, 'r'), st(855, 335, 'u'), st(1170, 805, 'd'), st(1280, 850, 'r'), st(1598, 850, 'r'), st(250, 245, 'd'), st(875, 110, 'u')].join('');
  const tracejado = `${poli([[875, 245], [875, 110]])}M${poli([[1375, 335], [1375, 805]]).slice(1)}`;
  const caminho = `${poli([[0, y], [102, y]])}M${poli([[300, y], [342, y]]).slice(1)}M${poli([[450, y], [492, y]]).slice(1)}M${poli([[690, y], [772, y]]).slice(1)}M${poli([[970, y], [1038, y]]).slice(1)}M${poli([[1094, y], [1114, y]]).slice(1)}M${poli([[1220, y], [1272, y]]).slice(1)}M${poli([[1470, y], [1552, y]]).slice(1)}M${poli([[1750, y], [2000, y]]).slice(1)}`;
  const caminhoSetas = [st(110, y, 'r', 22), st(350, y, 'r', 22), st(500, y, 'r', 22), st(780, y, 'r', 22), st(1046, y, 'r', 22), st(1120, y, 'r', 22), st(1280, y, 'r', 22), st(1560, y, 'r', 22)].join('');
  return { estrutura, setas, tracejado, caminho, caminhoSetas };
} });

const topoEstreito = (espelho) => fluxoAberto({ L: 800, A: 1400, espelho, construtor: ({ ct, at, lo, poli, st, L, A }) => {
  const x = 135;
  const estrutura = `<path d="M270 0V${A}M540 0V${A}"/>` +
    at(40, 130, 190, 90) + lo(x, 330, 50, 'x') + at(40, 460, 190, 90) + ct(x, 650, 24) + ct(x, 650, 18) + at(40, 760, 190, 90) + lo(x, 960, 50, 'o') + at(40, 1070, 190, 90) +
    at(300, 285, 190, 90) + at(300, 605, 190, 90) + at(580, 285, 190, 90) + at(580, 1070, 190, 90) +
    `<path d="${poli([[185, 330], [292, 330]])}M${poli([[395, 375], [395, 605]]).slice(1)}M${poli([[300, 650], [162, 650]]).slice(1)}M${poli([[675, 375], [675, 1070]]).slice(1)}M${poli([[580, 1115], [238, 1115]]).slice(1)}M${poli([[675, 285], [675, 0]]).slice(1)}M${poli([[x, 1160], [x, 1400]]).slice(1)}M${poli([[800, 700], [740, 700]]).slice(1)}"/>`;
  const setas = [st(300, 330, 'r'), st(395, 605, 'd'), st(160, 650, 'l'), st(675, 1070, 'd'), st(230, 1115, 'l')].join('');
  const tracejado = poli([[490, 330], [580, 330]]);
  const caminho = `${poli([[x, 0], [x, 122]])}M${poli([[x, 220], [x, 272]]).slice(1)}M${poli([[x, 380], [x, 452]]).slice(1)}M${poli([[x, 550], [x, 618]]).slice(1)}M${poli([[x, 682], [x, 752]]).slice(1)}M${poli([[x, 850], [x, 902]]).slice(1)}M${poli([[x, 1010], [x, 1062]]).slice(1)}M${poli([[x, 1160], [x, 1400]]).slice(1)}`;
  const caminhoSetas = [st(x, 130, 'd', 22), st(x, 280, 'd', 22), st(x, 460, 'd', 22), st(x, 626, 'd', 22), st(x, 760, 'd', 22), st(x, 910, 'd', 22), st(x, 1070, 'd', 22)].join('');
  return { estrutura, setas, tracejado, caminho, caminhoSetas };
} });
const svgAberto = (L, A, d) => svg(L, A, d.estrutura, d.setas, d.tracejado);
const caminhoAberto = (L, A, d) => caminhoSvg(L, A, d.caminho, d.caminhoSetas);
const tl = topoLargo(false), te = topoEstreito(false), pl = topoLargo(true), pe = topoEstreito(true);

const arquivos = {
  'fundo-bpmn.svg': svg(1200, 720, largo.estrutura, largo.setas, largo.tracejado),
  'fundo-bpmn-caminho.svg': caminhoSvg(1200, 720, largo.caminho, largo.caminhoSetas),
  'fundo-bpmn-movel.svg': svg(480, 700, estreito.estrutura, estreito.setas, estreito.tracejado),
  'fundo-bpmn-caminho-movel.svg': caminhoSvg(480, 700, estreito.caminho, estreito.caminhoSetas),
  'fundo-fluxo.svg': svgAberto(2000, 1000, tl),
  'fundo-fluxo-caminho.svg': caminhoAberto(2000, 1000, tl),
  'fundo-fluxo-movel.svg': svgAberto(800, 1400, te),
  'fundo-fluxo-caminho-movel.svg': caminhoAberto(800, 1400, te),
  'fundo-fluxo-esq.svg': svgAberto(2000, 1000, pl),
  'fundo-fluxo-esq-caminho.svg': caminhoAberto(2000, 1000, pl),
  'fundo-fluxo-esq-movel.svg': svgAberto(800, 1400, pe),
  'fundo-fluxo-esq-caminho-movel.svg': caminhoAberto(800, 1400, pe),
};
for (const [nome, conteudo] of Object.entries(arquivos)) {
  writeFileSync(join(DESTINO, nome), conteudo, 'utf8');
  console.log(`  gravado  img/marca/${nome} (${Buffer.byteLength(conteudo)} bytes)`);
}
