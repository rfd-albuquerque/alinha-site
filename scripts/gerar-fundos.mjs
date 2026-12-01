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

const arquivos = {
  'fundo-bpmn.svg': svg(1200, 720, largo.estrutura, largo.setas, largo.tracejado),
  'fundo-bpmn-caminho.svg': caminhoSvg(1200, 720, largo.caminho, largo.caminhoSetas),
  'fundo-bpmn-movel.svg': svg(480, 700, estreito.estrutura, estreito.setas, estreito.tracejado),
  'fundo-bpmn-caminho-movel.svg': caminhoSvg(480, 700, estreito.caminho, estreito.caminhoSetas),
};
for (const [nome, conteudo] of Object.entries(arquivos)) {
  writeFileSync(join(DESTINO, nome), conteudo, 'utf8');
  console.log(`  gravado  img/marca/${nome} (${Buffer.byteLength(conteudo)} bytes)`);
}
