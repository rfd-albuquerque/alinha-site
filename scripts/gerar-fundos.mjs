#!/usr/bin/env node
// Gera os fundos BPMN de img/marca/ (missões 06 a 09). Uso: node scripts/gerar-fundos.mjs
// Oito máscaras em preto opaco (a cor vem do CSS, em css/marca.css e css/estilo.css):
//   fundo-fluxo.svg e fundo-fluxo-movel.svg                  estrutura (topo e páginas de texto), fluxo da esquerda
//   fundo-fluxo-esq.svg e fundo-fluxo-esq-movel.svg          estrutura espelhada (pilares e rodapé), nasce na borda direita
//   *-caminho*.svg                                            só uma raia, que recebe a cor de destaque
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

// ---------- Fluxo denso (missão 09): textura sutil, escala de ~62% e muitas etapas ----------
// Gerado de forma determinística (semente fixa), raia por raia: atividades, gateways (exclusivo, paralelo, inclusivo),
// eventos intermediários e de início/fim, com tamanhos e espaçamentos variados para não formar estampa repetida.
// As raias são só linhas que cruzam o desenho de ponta a ponta; o fluxo entra e sai pelas bordas.
// Gateways descem para a raia seguinte quando há uma atividade logo abaixo; algumas atividades trocam mensagens
// (tracejado). Uma raia inteira vai para o arquivo "caminho" (cor de destaque).
function aleatorio(semente) {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fluxoDenso({ L, A, eixo = 'x', espelho = false, semente = 1, raia = 260, caminhoRaia = 1 }) {
  const rnd = aleatorio(semente);
  const entre = (a, b) => a + rnd() * (b - a);
  const comp = eixo === 'x' ? L : A; // extensão ao longo do fluxo
  const larg = eixo === 'x' ? A : L; // extensão através das raias
  // Converte coordenadas (u ao longo do fluxo, v através das raias) para (x, y), com espelho horizontal opcional.
  const P = (u, v) => {
    let x = eixo === 'x' ? u : v;
    const y = eixo === 'x' ? v : u;
    if (espelho) x = L - x;
    return [N(x), N(y)];
  };
  const dirFluxo = (sentido) => {
    // sentido 'frente' (ao longo do fluxo) ou 'desce' (para a raia seguinte)
    let d = eixo === 'x' ? (sentido === 'frente' ? 'r' : 'd') : (sentido === 'frente' ? 'd' : 'r');
    if (espelho && (d === 'r' || d === 'l')) d = d === 'r' ? 'l' : 'r';
    return d;
  };
  const linha = (pts) => 'M' + pts.map(([u, v]) => P(u, v).join(' ')).join('L');
  const ponta = (u, v, sentido) => { const [x, y] = P(u, v); return seta(x, y, dirFluxo(sentido), 14); };

  const centros = [];
  for (let v = raia / 2; v < larg + raia / 2; v += raia) centros.push(v);
  const raias = [];
  const estrutura = [];
  const setas = [];
  const tracejado = [];
  const caminho = [];
  const caminhoSetas = [];
  // Linhas das raias (sem moldura): cruzam o desenho inteiro.
  for (let v = raia; v < larg; v += raia) estrutura.push(`<path d="${linha([[0, v], [comp, v]])}"/>`);

  centros.forEach((vc, k) => {
    const elementos = [];
    let u = -entre(40, 220); // começa fora do desenho: o fluxo entra pela borda
    let anterior = null;
    let primeiro = true;
    let recomeca = false;
    while (u < comp + 120) {
      const sorte = rnd();
      let el;
      if (recomeca || (primeiro && rnd() < 0.35)) el = { tipo: 'inicio', r: 15 };
      else if (sorte < 0.58) el = { tipo: 'tarefa', a: Math.round(entre(130, 200)), b: 64 };
      else if (sorte < 0.8) el = { tipo: 'gateway', s: 30, marca: ['x', 'o', '+'][Math.floor(rnd() * 3)] };
      else if (sorte < 0.93) el = { tipo: 'intermediario', r: 16 };
      else el = { tipo: 'fim', r: 15 };
      primeiro = false; recomeca = false;
      // extensão ao longo do fluxo: tarefa no eixo x usa a largura; no eixo y, a altura (a atividade fica sempre deitada)
      const ext = el.tipo === 'tarefa' ? (eixo === 'x' ? el.a : el.b) : el.tipo === 'gateway' ? el.s * 2 : el.r * 2;
      el.u0 = u; el.u1 = u + ext; el.uc = u + ext / 2; el.vc = vc;
      elementos.push(el);
      if (anterior && anterior.tipo !== 'fim') {
        const seg = [[anterior.u1, vc], [el.u0, vc]];
        if (k === caminhoRaia) caminho.push(linha(seg)); else estrutura.push(`<path d="${linha(seg)}"/>`);
        (k === caminhoRaia ? caminhoSetas : setas).push(ponta(el.u0, vc, 'frente'));
      }
      anterior = el;
      if (el.tipo === 'fim') { u = el.u1 + entre(70, 160); anterior = null; recomeca = true; continue; }
      u = el.u1 + entre(46, 86);
    }
    // sai pela borda: o último elemento continua até fora do desenho
    if (anterior) { const saida = linha([[anterior.u1, vc], [comp + 40, vc]]); if (k === caminhoRaia) caminho.push(saida); else estrutura.push(`<path d="${saida}"/>`); }
    raias.push(elementos);
  });

  // Desenho dos elementos (atividade sempre deitada: largura 'a' no x quando o fluxo é horizontal).
  for (const elementos of raias) {
    for (const el of elementos) {
      const [cx, cy] = P(el.uc, el.vc);
      if (el.tipo === 'tarefa') {
        const w = eixo === 'x' ? el.a : 170;
        const h = eixo === 'x' ? el.b : 64;
        estrutura.push(atividade(N(cx - w / 2), N(cy - h / 2), w, h));
      } else if (el.tipo === 'gateway') {
        estrutura.push(`<path d="M${cx} ${cy - el.s}L${cx + el.s} ${cy}L${cx} ${cy + el.s}L${cx - el.s} ${cy}z"/>`);
        const m = 10;
        if (el.marca === 'x') estrutura.push(`<path d="M${cx - m} ${cy - m}L${cx + m} ${cy + m}M${cx + m} ${cy - m}L${cx - m} ${cy + m}"/>`);
        else if (el.marca === '+') estrutura.push(`<path d="M${cx} ${cy - m - 3}V${cy + m + 3}M${cx - m - 3} ${cy}H${cx + m + 3}"/>`);
        else estrutura.push(circulo(cx, cy, 11));
      } else if (el.tipo === 'intermediario') {
        estrutura.push(circulo(cx, cy, el.r) + circulo(cx, cy, el.r - 5));
      } else if (el.tipo === 'fim') {
        estrutura.push(circulo(cx, cy, el.r, 6));
      } else {
        estrutura.push(circulo(cx, cy, el.r));
      }
    }
  }
  // Ligações entre raias: gateway desce para a atividade logo abaixo; algumas atividades trocam mensagens.
  const metadeTransversal = (el) => (el.tipo === 'tarefa' ? (eixo === 'x' ? el.b / 2 : 85) : el.tipo === 'gateway' ? el.s : el.r);
  const metadeLongitudinal = (el) => (el.tipo === 'tarefa' ? (eixo === 'x' ? el.a / 2 : 32) : el.tipo === 'gateway' ? el.s : el.r);
  for (let k = 0; k < raias.length - 1; k++) {
    for (const el of raias[k]) {
      if (el.u1 < 0 || el.u0 > comp) continue;
      const alvo = raias[k + 1].find((o) => o.tipo === 'tarefa' && Math.abs(o.uc - el.uc) < metadeLongitudinal(o) - 18);
      if (!alvo) continue;
      const v0 = el.vc + metadeTransversal(el);
      const v1 = alvo.vc - metadeTransversal(alvo);
      if (el.tipo === 'gateway' && rnd() < 0.75) {
        estrutura.push(`<path d="${linha([[el.uc, v0], [el.uc, v1]])}"/>`);
        setas.push(ponta(el.uc, v1, 'desce'));
      } else if (el.tipo === 'tarefa' && rnd() < 0.22) {
        tracejado.push(linha([[el.uc, v0], [el.uc, v1]]));
        setas.push(ponta(el.uc, v1, 'desce'));
      }
    }
  }
  return { estrutura: estrutura.join(''), setas: setas.join(''), tracejado: tracejado.join(''), caminho: caminho.join(''), caminhoSetas: caminhoSetas.join('') };
}
const fino = (L, A, d) => svg(L, A, d.estrutura, d.setas, d.tracejado).replace('stroke-width="3"', 'stroke-width="2.6"').replace('stroke-dasharray="12 9"', 'stroke-dasharray="10 8"');
const finoCaminho = (L, A, d) => caminhoSvg(L, A, d.caminho, d.caminhoSetas).replace('stroke-width="5"', 'stroke-width="3.6"');
// Topo e páginas de texto: fluxo da esquerda para a direita. Pilares e rodapé: espelhado (nasce na borda direita).
const denso = {
  topo: fluxoDenso({ L: 3200, A: 1600, semente: 7, caminhoRaia: 1 }),
  topoMovel: fluxoDenso({ L: 1300, A: 2275, eixo: 'y', semente: 11, caminhoRaia: 1 }),
  esq: fluxoDenso({ L: 3200, A: 1600, espelho: true, semente: 23, caminhoRaia: 2 }),
  esqMovel: fluxoDenso({ L: 1300, A: 2275, eixo: 'y', espelho: true, semente: 31, caminhoRaia: 3 }),
};

const arquivos = {
  'fundo-fluxo.svg': fino(3200, 1600, denso.topo),
  'fundo-fluxo-caminho.svg': finoCaminho(3200, 1600, denso.topo),
  'fundo-fluxo-movel.svg': fino(1300, 2275, denso.topoMovel),
  'fundo-fluxo-caminho-movel.svg': finoCaminho(1300, 2275, denso.topoMovel),
  'fundo-fluxo-esq.svg': fino(3200, 1600, denso.esq),
  'fundo-fluxo-esq-caminho.svg': finoCaminho(3200, 1600, denso.esq),
  'fundo-fluxo-esq-movel.svg': fino(1300, 2275, denso.esqMovel),
  'fundo-fluxo-esq-caminho-movel.svg': finoCaminho(1300, 2275, denso.esqMovel),
};
for (const [nome, conteudo] of Object.entries(arquivos)) {
  writeFileSync(join(DESTINO, nome), conteudo, 'utf8');
  console.log(`  gravado  img/marca/${nome} (${Buffer.byteLength(conteudo)} bytes)`);
}
