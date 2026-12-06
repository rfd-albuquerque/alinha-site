#!/usr/bin/env node
// Confere se cada título, parágrafo, item e rótulo do texto revisado aparece literalmente em index.html,
// se os trechos em **negrito** do texto saem em <strong> (e só eles, dentro de <main>) e se os textos do leitor
// (comentário junto à matéria) estão na página.
// Uso: node scripts/conferir-texto.mjs [caminho-do-texto.md]
// O texto fica fora do repositório do site (../conteudo/).
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
export const TEXTO_APROVADO = join(RAIZ, '..', 'conteudo', 'Alinha-Texto-Revisado-do-Site.md');

const normalizar = (s) => s.normalize('NFC').replace(/\s+/g, ' ').trim();

// Rótulos editoriais: dizem em qual componente vai o texto. Os de "Menu", "Colunas" e "Cartões" trazem listas.
const ROTULOS = /^\*\*(Menu|Botão|Apoio do botão|Botão da matéria|Solução|Título no monitor|Colunas do painel|Cartões do painel|Legenda da animação|Controle da animação|Entrega)\*\* · (.+)$/;
const LISTAS = new Set(['Menu', 'Colunas do painel', 'Cartões do painel']);
const COM_ROTULO = new Set(['Solução', 'Entrega']);

export function fragmentosAprovados(md) {
  const fragmentos = [];
  const hrefs = [];
  const atributos = [];   // textos que vão em atributos (descrição acessível, URL de origem)
  const alternativas = {}; // fragmento -> texto que o substitui num modo do componente
  const negritos = [];

  md = md.replace(/\r/g, '');
  // Comentários: textos de estados (leitor) e descrições acessíveis. Linhas "Rótulo · texto".
  md = md.replace(/<!--([\s\S]*?)-->/g, (_, corpo) => {
    for (let linha of corpo.split('\n')) {
      linha = linha.trim();
      const m = linha.match(/^(.+?) · (.+)$/);
      if (!m) continue;
      const [, rotulo, texto] = m;
      if (/^Origem da página/.test(rotulo)) atributos.push(texto.trim());
      else if (/^Descrição acessível/.test(rotulo)) atributos.push(normalizar(texto));
      else if (/^Botão do cartão no modo resumido/.test(rotulo)) alternativas.resumo = normalizar(texto);
      else fragmentos.push(normalizar(texto));
    }
    return '\n';
  });

  for (let linha of md.split('\n')) {
    linha = linha.trim();
    if (!linha || /^-{3,}$/.test(linha) || /^\|[-| ]+\|$/.test(linha)) continue;
    linha = linha.replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, (_, texto, url) => { hrefs.push(url); return texto; });
    let partes;
    const rotulo = linha.match(ROTULOS);
    if (rotulo) {
      partes = LISTAS.has(rotulo[1]) ? rotulo[2].split(' · ') : [rotulo[2]];
      if (COM_ROTULO.has(rotulo[1])) partes.unshift(rotulo[1]);
      if (rotulo[1] === 'Botão da matéria') alternativas.materia = normalizar(rotulo[2]);
    } else {
      if (!/^#{1,6}\s|^\*\*\d+\.\s/.test(linha) && !/^\*\*[^*]+\*\*$/.test(linha)) {
        for (const [, n] of linha.matchAll(/\*\*([^*]+)\*\*/g)) negritos.push(normalizar(n));
      }
      if (linha.startsWith('|')) partes = linha.split('|');
      else {
        linha = linha.replace(/^#{1,6}\s+/, '').replace(/^>\s*/, '').replace(/^[-*]\s+/, '');
        partes = linha.split(' · ');
      }
    }
    for (let p of partes) {
      p = p.trim().replace(/\*\*/g, '').replace(/^\*(.+)\*$/, '$1').replace(/^\d+\.\s+/, '').replace(/^“(.+)”$/, '$1');
      if (p.trim()) fragmentos.push(normalizar(p));
    }
  }
  const alt = {};
  if (alternativas.materia && alternativas.resumo) alt[alternativas.materia] = alternativas.resumo;
  return { fragmentos, hrefs, atributos, alternativas: alt, negritos };
}

export function textoVisivel(html) {
  return normalizar(html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|title|desc)\b[\s\S]*?<\/\1>/g, ' ')
    .replace(/<\/?(span|a|strong|em|b|i|time)\b[^>]*>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&'));
}

const decodificar = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

export function conferir(md, html) {
  const { fragmentos, hrefs, atributos, alternativas, negritos } = fragmentosAprovados(md);
  const visivel = textoVisivel(html);
  const presente = (f) => visivel.includes(f) || (alternativas[f] !== undefined && visivel.includes(alternativas[f]));
  const main = (html.match(/<main[\s\S]*<\/main>/) || [html])[0];
  const fortes = [...main.matchAll(/<strong>([\s\S]*?)<\/strong>/g)].map((m) => normalizar(decodificar(m[1])));
  const atributosHtml = decodificar(html);
  return {
    total: fragmentos.length,
    faltando: fragmentos.filter((f) => !presente(f)),
    hrefsFaltando: hrefs.filter((u) => !html.includes(`href="${u}"`)),
    atributosFaltando: atributos.filter((a) => !atributosHtml.includes(`"${a}"`)),
    negritosFaltando: negritos.filter((n) => !fortes.includes(n)),
    negritosSobrando: fortes.filter((f) => !negritos.includes(f)),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const caminho = process.argv[2] || TEXTO_APROVADO;
  if (!existsSync(caminho)) { console.error(`Texto não encontrado: ${caminho}`); process.exit(1); }
  const r = conferir(readFileSync(caminho, 'utf8'), readFileSync(join(RAIZ, 'index.html'), 'utf8'));
  for (const f of r.faltando) console.log(`FALTA  ${f}`);
  for (const u of r.hrefsFaltando) console.log(`FALTA  link ${u}`);
  for (const a of r.atributosFaltando) console.log(`FALTA  atributo "${a}"`);
  for (const n of r.negritosFaltando) console.log(`FALTA  negrito "${n}"`);
  for (const n of r.negritosSobrando) console.log(`SOBRA  negrito "${n}"`);
  console.log(`${r.total - r.faltando.length} de ${r.total} fragmentos presentes; negritos: ${r.negritosSobrando.length + r.negritosFaltando.length ? 'divergem' : 'conferem'}.`);
  const erros = r.faltando.length + r.hrefsFaltando.length + r.atributosFaltando.length + r.negritosFaltando.length + r.negritosSobrando.length;
  process.exit(erros ? 1 : 0);
}
