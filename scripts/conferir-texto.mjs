#!/usr/bin/env node
// Confere se cada título, parágrafo, item e rótulo do texto aprovado aparece literalmente em index.html.
// Uso: node scripts/conferir-texto.mjs [caminho-do-texto.md]
// O texto aprovado fica fora do repositório do site (../conteudo/).
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
export const TEXTO_APROVADO = join(RAIZ, '..', 'conteudo', 'Alinha-Texto-Aprovado-do-Site.md');

const normalizar = (s) => s.normalize('NFC').replace(/\s+/g, ' ').trim();

export function fragmentosAprovados(md) {
  const fragmentos = [];
  const hrefs = [];
  for (let linha of md.replace(/\r/g, '').split('\n')) {
    linha = linha.trim();
    if (!linha || /^-{3,}$/.test(linha) || /^\|[-| ]+\|$/.test(linha)) continue;
    linha = linha.replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, (_, texto, url) => { hrefs.push(url); return texto; });
    let partes;
    const rotulo = linha.match(/^\*\*(Menu|Botão|Apoio do botão|Legenda da animação|Controle da animação|Entrega)\*\* · (.+)$/);
    if (rotulo) {
      partes = rotulo[1] === 'Menu' ? rotulo[2].split(' · ') : [rotulo[2]];
      if (rotulo[1] === 'Entrega') partes.unshift('Entrega');
    } else if (linha.startsWith('|')) {
      partes = linha.split('|');
    } else {
      linha = linha.replace(/^#{1,6}\s+/, '').replace(/^>\s*/, '').replace(/^[-*]\s+/, '');
      partes = linha.split(' · ');
    }
    for (let p of partes) {
      p = p.trim().replace(/\*\*/g, '').replace(/^\*(.+)\*$/, '$1').replace(/^\d+\.\s+/, '').replace(/^“(.+)”$/, '$1');
      if (p.trim()) fragmentos.push(normalizar(p));
    }
  }
  return { fragmentos, hrefs };
}

export function textoVisivel(html) {
  return normalizar(html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|title|desc)\b[\s\S]*?<\/\1>/g, ' ')
    .replace(/<\/?(span|a|strong|em|b|i|time)\b[^>]*>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&'));
}

export function conferir(md, html) {
  const { fragmentos, hrefs } = fragmentosAprovados(md);
  const visivel = textoVisivel(html);
  return {
    total: fragmentos.length,
    faltando: fragmentos.filter((f) => !visivel.includes(f)),
    hrefsFaltando: hrefs.filter((u) => !html.includes(`href="${u}"`)),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const caminho = process.argv[2] || TEXTO_APROVADO;
  if (!existsSync(caminho)) { console.error(`Texto aprovado não encontrado: ${caminho}`); process.exit(1); }
  const r = conferir(readFileSync(caminho, 'utf8'), readFileSync(join(RAIZ, 'index.html'), 'utf8'));
  for (const f of r.faltando) console.log(`FALTA  ${f}`);
  for (const u of r.hrefsFaltando) console.log(`FALTA  link ${u}`);
  console.log(`${r.total - r.faltando.length} de ${r.total} fragmentos presentes.`);
  process.exit(r.faltando.length || r.hrefsFaltando.length ? 1 : 0);
}
