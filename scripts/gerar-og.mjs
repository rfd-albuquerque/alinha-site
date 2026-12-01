#!/usr/bin/env node
// Gera og.png (imagem de 1200x630 que aparece ao compartilhar o link no WhatsApp e nas redes)
// a partir de src/og.html, usando o Chrome ou o Edge instalado no computador, em modo headless.
// Uso: node scripts/gerar-og.mjs   (rode de novo ao trocar nome, slogan ou cores)

import { readFileSync, writeFileSync, mkdtempSync, rmSync, existsSync, statSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { compilar, renderizar } from './gerar.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const CANDIDATOS = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);

const navegador = CANDIDATOS.find((c) => existsSync(c));
if (!navegador) {
  console.error('Chrome ou Edge não encontrado. Defina CHROME_PATH com o caminho do navegador.');
  process.exit(1);
}

const config = JSON.parse(readFileSync(join(RAIZ, 'config.json'), 'utf8'));
const textos = JSON.parse(readFileSync(join(RAIZ, 'src/textos.json'), 'utf8'));
const complemento = config.nome_completo.split(' — ')[1] || '';
const dados = { site: config, t: textos, complemento, marca_css: pathToFileURL(join(RAIZ, 'css/marca.css')).href };
const html = renderizar(compilar(readFileSync(join(RAIZ, 'src/og.html'), 'utf8'), 'og.html'), [dados], { origem: 'og.html', parcial: () => [] });

const pasta = mkdtempSync(join(tmpdir(), 'og-'));
const pagina = join(pasta, 'og.html');
const saida = join(RAIZ, 'og.png');
const captura = join(pasta, 'captura.png');
writeFileSync(pagina, html, 'utf8');
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  execFileSync(navegador, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
    `--user-data-dir=${join(pasta, 'perfil')}`, '--force-device-scale-factor=1', '--window-size=1200,630',
    `--screenshot=${captura}`, pathToFileURL(pagina).href,
  ], { stdio: 'ignore', timeout: 60000 });
  // No Windows o lançador do Chrome pode voltar antes de a captura terminar: espera o arquivo estabilizar.
  let tamanho = -1;
  for (let i = 0; i < 60; i++) {
    const atual = existsSync(captura) ? statSync(captura).size : 0;
    if (atual > 0 && atual === tamanho) break;
    tamanho = atual;
    await esperar(500);
  }
  if (!existsSync(captura) || statSync(captura).size === 0) throw new Error('O navegador não gerou a captura.');
  copyFileSync(captura, saida);
} finally {
  await esperar(500);
  rmSync(pasta, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
}
console.log(`og.png gerado (${statSync(saida).size} bytes)`);
