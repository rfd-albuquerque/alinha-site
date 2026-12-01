#!/usr/bin/env node
// Servidor local para conferir o site antes de publicar. Imita o Cloudflare Pages:
// endereços sem .html, página 404 e os cabeçalhos do arquivo _headers (inclusive a CSP).
// Uso: node scripts/servir.mjs [porta]   ->  http://127.0.0.1:8080
// Como o Cloudflare, comprime texto (brotli ou gzip) quando o navegador aceita. --sem-compressao desliga.
// Sem dependências. Só escuta no próprio computador (127.0.0.1).

import { createServer } from 'node:http';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, join, normalize, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORTA = Number(process.argv[2]) || 8080;
const COMPRIMIR = !process.argv.includes('--sem-compressao');

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

// Lê o _headers: blocos "caminho" seguidos de linhas recuadas "Nome: valor".
function lerRegras() {
  const arquivo = join(RAIZ, '_headers');
  if (!existsSync(arquivo)) return [];
  const regras = [];
  let atual = null;
  for (const linha of readFileSync(arquivo, 'utf8').split(/\r?\n/)) {
    if (!linha.trim() || linha.trim().startsWith('#')) continue;
    if (/^\s/.test(linha) && atual) {
      const i = linha.indexOf(':');
      atual.cabecalhos.push([linha.slice(0, i).trim(), linha.slice(i + 1).trim()]);
    } else {
      const padrao = linha.trim();
      const regex = new RegExp('^' + padrao.split('*').map((p) => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
      atual = { regex, cabecalhos: [] };
      regras.push(atual);
    }
  }
  return regras;
}

function arquivoDe(caminho) {
  let decodificado;
  try {
    decodificado = decodeURIComponent(caminho);
  } catch {
    return null;
  }
  const seguro = normalize(decodificado).replace(/^([/\\])+/, '');
  const completo = join(RAIZ, seguro);
  if (!completo.startsWith(RAIZ + sep) && completo !== RAIZ) return null;
  if (seguro.split(/[/\\]/).some((p) => p.startsWith('.'))) return null; // .git, .gitattributes
  return completo;
}

const ehArquivo = (p) => p && existsSync(p) && statSync(p).isFile();

const servidor = createServer((req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORTA}`);
  let caminho = url.pathname;
  let status = 200;

  if (caminho.endsWith('.html')) {
    const limpo = caminho === '/index.html' ? '/' : caminho.slice(0, -5);
    res.writeHead(308, { Location: limpo + url.search });
    return res.end();
  }
  let arquivo = arquivoDe(caminho === '/' ? '/index.html' : caminho);
  if (!ehArquivo(arquivo) && !extname(caminho)) arquivo = arquivoDe(caminho + '.html');
  if (!ehArquivo(arquivo)) {
    arquivo = join(RAIZ, '404.html');
    status = 404;
  }

  const cabecalhos = { 'Content-Type': TIPOS[extname(arquivo)] || 'application/octet-stream', 'Cache-Control': 'no-store' };
  for (const regra of lerRegras()) {
    if (regra.regex.test(caminho)) for (const [nome, valor] of regra.cabecalhos) cabecalhos[nome] = valor;
  }
  // Localmente não há HTTPS: estas duas linhas só valem no ar.
  delete cabecalhos['Strict-Transport-Security'];
  if (cabecalhos['Content-Security-Policy']) {
    cabecalhos['Content-Security-Policy'] = cabecalhos['Content-Security-Policy'].replace(/;\s*upgrade-insecure-requests/, '');
  }
  let corpo = readFileSync(arquivo);
  const aceita = String(req.headers['accept-encoding'] || '');
  if (COMPRIMIR && /^(text\/|application\/(json|xml)|image\/svg)/.test(cabecalhos['Content-Type'])) {
    if (/\bbr\b/.test(aceita)) { corpo = brotliCompressSync(corpo); cabecalhos['Content-Encoding'] = 'br'; }
    else if (/\bgzip\b/.test(aceita)) { corpo = gzipSync(corpo); cabecalhos['Content-Encoding'] = 'gzip'; }
    cabecalhos.Vary = 'Accept-Encoding';
  }
  res.writeHead(status, cabecalhos);
  res.end(req.method === 'HEAD' ? undefined : corpo);
  console.log(`${status} ${req.method} ${url.pathname}`);
});

servidor.listen(PORTA, '127.0.0.1', () => {
  console.log(`Site em http://127.0.0.1:${PORTA}  (Ctrl+C para parar)`);
});
