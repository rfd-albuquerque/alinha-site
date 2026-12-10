// Testes do gerador. Rode: node --test scripts/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync, mkdtempSync, cpSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { conferir, TEXTO_APROVADO } from './conferir-texto.mjs';
import { gerarSite, validarConfig, formatarTelefone, compilar, renderizar, montarFaixa, marcarDestaques, negrito, ESPACO_LOGOS } from './gerar.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const configBase = () => JSON.parse(readFileSync(join(RAIZ, 'config.json'), 'utf8'));
const textosBase = () => JSON.parse(readFileSync(join(RAIZ, 'src/textos.json'), 'utf8'));
const gerar = (mudarConfig = () => {}, mudarTextos = () => {}) => {
  const config = configBase();
  const textos = textosBase();
  mudarConfig(config);
  mudarTextos(textos);
  return gerarSite({ config, textos }).arquivos;
};
const decodificarEntidades = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

test('gera as cinco saídas', () => {
  assert.deepEqual(Object.keys(gerar()).sort(), ['404.html', 'index.html', 'privacidade.html', 'robots.txt', 'sitemap.xml']);
});

test('os arquivos gravados estão atualizados em relação a config e modelos', () => {
  for (const [nome, conteudo] of Object.entries(gerar())) {
    assert.equal(readFileSync(join(RAIZ, nome), 'utf8'), conteudo, `${nome} desatualizado: rode node scripts/gerar.mjs`);
  }
});

test('botões de WhatsApp (topo, impacto, fluxogramas, final), barra fixa e rodapé, cada um com sua mensagem e origem', () => {
  const html = gerar()['index.html'];
  const config = configBase();
  const links = [...html.matchAll(/<a [^>]*href="(https:\/\/wa\.me\/[^"]+)"[^>]*data-origem="([a-z]+)"/g)];
  assert.equal(links.length, 6);
  const porOrigem = Object.fromEntries(links.map(([, href, origem]) => [origem, decodificarEntidades(href)]));
  const chaves = ['topo', 'impacto', 'fluxogramas', 'final', 'fixo'];
  for (const origem of chaves) {
    const url = new URL(porOrigem[origem]);
    assert.equal(url.pathname, `/${config.whatsapp}`);
    assert.equal(url.searchParams.get('text'), config.mensagens[origem]);
    assert.match(config.mensagens[origem], /diagnóstico gratuito/);
  }
  assert.match(porOrigem.topo, /diagn%C3%B3stico%20gratuito/);
  assert.equal(new URL(porOrigem.rodape).searchParams.get('text'), config.mensagens.topo);
  assert.equal(new Set(chaves.map((o) => config.mensagens[o])).size, chaves.length);
  for (const chave of ['{nome}', '{empresa}', '{necessidade}']) assert.ok(config.mensagens.formulario.includes(chave));
});

test('um único h1 e todas as âncoras internas existem', () => {
  const html = gerar()['index.html'];
  assert.equal((html.match(/<h1[\s>]/g) || []).length, 1);
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, 'id repetido');
  for (const [, alvo] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(alvo), `âncora sem destino: #${alvo}`);
  for (const [, alvo] of html.matchAll(/href="#([^"]+)"|<use href="#([^"]+)"/g)) if (alvo) assert.ok(ids.includes(alvo));
});

test('sem script ou estilo inline e sem recurso externo; o único link externo além do WhatsApp é a matéria citada', () => {
  const materia = textosBase().impacto.citacao.url;
  for (const [nome, html] of Object.entries(gerar())) {
    if (!nome.endsWith('.html')) continue;
    assert.doesNotMatch(html, /\sstyle=/, `${nome}: atributo style`);
    assert.doesNotMatch(html, /<style/, `${nome}: bloco style`);
    assert.doesNotMatch(html, /\son[a-z]+=/i, `${nome}: manipulador inline`);
    for (const [, tipo, corpo] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
      if (corpo.trim()) assert.match(tipo, /application\/ld\+json/, `${nome}: script inline executável`);
    }
    for (const [, url] of html.matchAll(/\ssrc="(https?:[^"]+)"/g)) assert.fail(`${nome}: recurso externo ${url}`);
    for (const [, url] of html.matchAll(/<[a-z]+ [^>]*\shref="(https?:[^"]+)"[^>]*>/g)) {
      if (url.startsWith('https://wa.me/') || url.startsWith(configBase().url_site) || url === materia) continue;
      assert.fail(`${nome}: link externo não previsto ${url}`);
    }
    for (const [tag] of html.matchAll(/<a [^>]*target="_blank"[^>]*>/g)) assert.match(tag, /rel="noopener noreferrer"/, `${nome}: ${tag}`);
  }
});

const logoX = (extra = {}) => ({ nome: 'Empresa X', arquivo: 'img/clientes/x.webp', largura: 200, altura: 100, altura_exibicao: 50, autorizado: true, ...extra });

test('faixa de logos oculta sem logo autorizado e visível com autorização', () => {
  assert.doesNotMatch(gerar((c) => { c.mostrar_logos = false; })['index.html'], /id="logos"/);
  assert.doesNotMatch(gerar((c) => { c.logos = []; })['index.html'], /id="logos"/);
  const semAutorizacao = gerar((c) => { c.logos = [logoX({ autorizado: false })]; });
  assert.doesNotMatch(semAutorizacao['index.html'], /id="logos"/);
  const comAutorizacao = gerar((c) => { c.logos = [logoX()]; })['index.html'];
  assert.match(comAutorizacao, /id="logos"/);
  assert.match(comAutorizacao, /alt="Logotipo da Empresa X"/, 'alt padrão: "Logotipo da <empresa>"');
  assert.match(gerar((c) => { c.logos = [logoX({ alt: 'Logotipo do Grupo X' })]; })['index.html'], /alt="Logotipo do Grupo X"/);
});

test('faixa de logos: cada arquivo listado existe, dentro do orçamento de 40 KB', () => {
  const { logos, mostrar_logos: mostrar } = configBase();
  assert.equal(mostrar, true);
  assert.ok(logos.length > 0);
  let total = 0;
  for (const l of logos) {
    assert.match(l.arquivo, /^img\/clientes\/[a-z0-9-]+\.(webp|png|svg)$/, l.arquivo);
    assert.ok(existsSync(join(RAIZ, l.arquivo)), `${l.arquivo} não existe`);
    total += statSync(join(RAIZ, l.arquivo)).size;
  }
  assert.ok(total <= 40 * 1024, `logos somam ${total} bytes (máximo 40 KB)`);
});

test('faixa de logos: só a primeira sequência é lida; cópias com aria-hidden e alt vazio', () => {
  const html = gerar()['index.html'];
  const secao = html.match(/<section id="logos"[\s\S]*?<\/section>/)[0];
  const { logos } = configBase();
  const imgs = [...secao.matchAll(/<img [^>]*>/g)].map((m) => m[0]);
  for (const img of imgs) {
    assert.match(img, /\salt="[^"]*"/, 'img sem alt');
    assert.match(img, /\swidth="\d+" height="\d+"/, 'img sem width e height');
    assert.match(img, /loading="lazy" decoding="async"/);
    assert.match(img, /src="\/img\/clientes\//, 'logo de fora do site');
  }
  const lista = secao.match(/<ul class="logos__lista"[\s\S]*?<\/ul>/)[0];
  const alts = [...lista.matchAll(/alt="([^"]*)"/g)].map((m) => m[1]);
  assert.deepEqual(alts, logos.map((l) => l.alt || `Logotipo da ${l.nome}`));
  const copias = secao.match(/<div class="logos__copias" aria-hidden="true">([\s\S]*?)<\/div>/)[1];
  assert.ok((copias.match(/<img /g) || []).length >= logos.length * 5, 'cópias insuficientes');
  assert.doesNotMatch(copias, /alt="[^"]/, 'cópia com alt preenchido');
  for (const item of copias.match(/<span [^>]*>/g)) assert.match(item, /aria-hidden="true"/);
  assert.match(secao, /<h2 id="logos-titulo"[^>]*>Algumas empresas que confiam no meu trabalho<\/h2>/);
  assert.doesNotMatch(secao, /logos__nota|Logotipos exibidos/, 'a nota de autorização saiu da faixa');
  assert.match(secao, /<button type="button" class="logos__pausa"[^>]*aria-controls="logos-trilho"[^>]*hidden>Pausar<\/button>/);
  assert.match(html, /<script src="\/js\/faixa\.js\?v=[0-9a-f]{8}" defer><\/script>/);
});

test('faixa de logos: repetições cobrem telas de 2560 px e a animação vai de 0 a -50%', () => {
  const faixa = montarFaixa(configBase().logos);
  assert.ok(faixa.repeticoes >= 3);
  assert.ok(faixa.largura_metade >= 2560, `metade com ${faixa.largura_metade} px`);
  assert.equal(faixa.copias.length, faixa.primeira.length * (faixa.repeticoes * 2 - 1));
  const um = montarFaixa([logoX()]);
  assert.equal(um.primeira[0].largura_exibicao, 100);
  assert.ok(um.largura_metade >= 2560 && um.repeticoes === Math.ceil(2560 / (100 + ESPACO_LOGOS)));
  const css = readFileSync(join(RAIZ, 'css/estilo.css'), 'utf8');
  assert.match(css, /@keyframes rolar\s*\{\s*from\s*\{\s*transform:\s*translateX\(0\);?\s*\}\s*to\s*\{\s*transform:\s*translateX\(-50%\);?\s*\}\s*\}/);
  assert.ok(css.includes(`padding-right: ${ESPACO_LOGOS / 16}rem`), 'espaço entre logos do CSS diferente do gerador');
  const reduzido = css.match(/@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*?)\n\}/)[1];
  assert.match(reduzido, /\.logos__trilho[^{]*\{[^}]*animation: none/);
  assert.match(reduzido, /\.logos__copias[^{]*\{[^}]*display: none/);
  assert.doesNotMatch(css, /(?<!backdrop-)filter:/, 'logos não podem receber filtro');
});

test('configuração dos logos: medidas obrigatórias', () => {
  assert.throws(() => validarConfig({ ...configBase(), logos: [logoX({ altura_exibicao: 0 })] }), /altura_exibicao/);
  assert.throws(() => validarConfig({ ...configBase(), logos: [logoX({ arquivo: 'https://exemplo.com/x.png' })] }), /arquivo/);
});

test('botões: "Agende um diagnóstico gratuito" nas seções e na barra fixa; "Abrir mensagem no WhatsApp" no formulário', () => {
  const html = gerar()['index.html'];
  const rotulos = [...html.matchAll(/<a [^>]*data-origem="(topo|impacto|fluxogramas|final|fixo)"[^>]*>(?:<svg[\s\S]*?<\/svg>)?([^<]+)<\/a>/g)].map((m) => [m[1], m[2].trim()]);
  assert.deepEqual(rotulos, ['topo', 'impacto', 'fluxogramas', 'final', 'fixo'].map((o) => [o, 'Agende um diagnóstico gratuito']));
  assert.doesNotMatch(html, /Falar no WhatsApp/);
  assert.match(html, /<button class="botao[^"]*" type="submit">[\s\S]*?Abrir mensagem no WhatsApp<\/button>/);
});

test('sem rótulo acima do h1 e sem caixa-alta forçada no CSS', () => {
  const html = gerar()['index.html'];
  assert.doesNotMatch(html, /class="rotulo"/);
  assert.doesNotMatch(readFileSync(join(RAIZ, 'css/estilo.css'), 'utf8'), /text-transform:\s*uppercase/);
});

test('como funciona: uma linha do tempo com as quatro fases, uma etapa-bloco por fase', () => {
  const html = gerar()['index.html'];
  const metodo = html.match(/<section id="metodo"[\s\S]*?<\/section>\s*<\/div>\s*<\/div>\s*<\/section>/)[0];
  assert.equal((metodo.match(/class="linha-tempo"/g) || []).length, 1);
  assert.doesNotMatch(metodo, /class="regua"/);
  const fases = [...metodo.matchAll(/<h3 id="fase-\d"[^>]*>([^<]+)<\/h3>/g)].map((m) => m[1].trim());
  assert.doesNotMatch(metodo, /fase__marca/, 'os losangos antes dos nomes das fases saíram');
  assert.deepEqual(fases, ['Diagnóstico', 'Direção', 'Desenho', 'Implantação']);
  const numeros = [...metodo.matchAll(/<li class="etapa" value="(\d)">/g)].map((m) => Number(m[1]));
  assert.deepEqual(numeros, [1, 2, 3, 4]);
  assert.doesNotMatch(metodo, /fase__faixa/, 'sem rótulo "Etapa N": o número do círculo é o da fase');
});

test('metodologia BPMN: só texto, AS IS antes de TO BE, depois a leitura do modelo e a chamada; sem desenhos nem tabela', () => {
  const html = gerar()['index.html'];
  const secao = html.match(/<section id="fluxogramas"[\s\S]*?<\/section>/)[0];
  assert.ok(html.indexOf('id="fluxogramas"') < html.indexOf('id="metodo"'));
  assert.match(secao, /<h2 id="fluxogramas-titulo">Metodologia de trabalho BPMN<\/h2>/);
  const passos = [...secao.matchAll(/<h3 class="bpmn-passo__titulo"><span class="bpmn-passo__num">(\d)\.<\/span> ([^<]+)<\/h3>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(passos, [['1', 'Fluxograma do processo atual (AS IS)'], ['2', 'Fluxograma aprovado para implantação (TO BE)']]);
  const ordem = ['Fluxograma do processo atual (AS IS)', 'Fluxograma aprovado para implantação (TO BE)', 'Como ler um modelo de fluxo BPMN', 'data-origem="fluxogramas"'].map((t) => secao.indexOf(t));
  assert.deepEqual([...ordem].sort((a, b) => a - b), ordem, 'sequência AS IS -> TO BE -> leitura -> chamada');
  assert.ok(ordem.every((i) => i > 0));
  // Desde 10/12/2026 (pedido do Rafael) a seção tem um desenho decorativo do fluxo com raias: sem texto, sem tipo de processo, escondido da leitura de tela.
  const fig = secao.match(/<figure class="fluxo" data-fluxo>[\s\S]*?<\/figure>/)[0];
  assert.match(fig, /aria-hidden="true"/);
  assert.doesNotMatch(fig, /<text|<title|aria-label/);
  assert.doesNotMatch(secao, /<table|etiqueta|exemplo__repetir|Os fluxogramas que ficam|Exemplo ilustrativo/);
  assert.doesNotMatch(secao.replace(/<div class="chamada">[\s\S]*?<\/div>/, ''), /Rafael/);
});

test('regimentos e minutas: a solução diz que a minuta passa por revisão de um advogado; destaques mantidos', () => {
  const t = textosBase();
  assert.match(t.servicos.itens.find((i) => i.icone === 'regimento').solucao, /revisão de um advogado/);
  assert.doesNotMatch(gerar()['index.html'], /cartao--destaque|cartao__arte/, 'um só estilo de cartão');
});

test('seção Sobre: só com a flag e a bio; foto em duas larguras, com alt factual, lazy e fora de og/JSON-LD', () => {
  assert.doesNotMatch(gerar((c) => { c.mostrar_sobre = false; })['index.html'], /id="sobre"/);
  assert.doesNotMatch(gerar(() => {}, (t) => { t.sobre.paragrafos = []; })['index.html'], /id="sobre"/);
  assert.doesNotMatch(gerar((c) => { c.sobre = { foto: '' }; })['index.html'], /sobre__foto/);
  const html = gerar()['index.html'];
  const img = html.match(/<img class="sobre__foto"[^>]*>/)[0];
  assert.match(img, /src="\/img\/foto-rafael-800\.webp"/);
  assert.match(img, /srcset="\/img\/foto-rafael-480\.webp 480w, \/img\/foto-rafael-800\.webp 800w"/);
  assert.match(img, /sizes="[^"]+"/);
  assert.match(img, /alt="Retrato de Rafael Albuquerque, de óculos, barba e camiseta vinho, de braços cruzados"/);
  assert.match(img, /width="800" height="1000" loading="lazy" decoding="async"/);
  assert.doesNotMatch(html.match(/<head>[\s\S]*<\/head>/)[0], /foto-rafael/);
  assert.throws(() => gerar((c) => { c.sobre = { foto: 'img/nao-existe.webp' }; }), /não existe/);
  assert.throws(() => gerar((c) => { c.sobre = { foto: '../foto.webp' }; }), /sobre\.foto/);
});

test('foto: dois WebP 4:5 de até 64 KB, sem EXIF nem perfil de cor embutido', () => {
  for (const [largura, altura] of [[480, 600], [800, 1000]]) {
    const b = readFileSync(join(RAIZ, `img/foto-rafael-${largura}.webp`));
    assert.ok(b.length <= 64 * 1024, `${largura}: ${b.length} bytes`);
    assert.equal(b.toString('ascii', 8, 12), 'WEBP');
    assert.doesNotMatch(b.toString('latin1'), /EXIF|ICCP|XMP /);
    assert.equal(b.toString('ascii', 12, 16), 'VP8 ');
    assert.deepEqual([b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff], [largura, altura]);
  }
});

test('o Sobre não repete os nomes das empresas da faixa de logos', () => {
  const html = gerar()['index.html'];
  const sobre = html.match(/<section id="sobre"[\s\S]*?<\/section>/)[0];
  assert.doesNotMatch(sobre, /Grupo N9|Fórmula Caruaru|AutoVip|Caruá Auto Center|Já trabalhei com/);
});

test('rodapé mostra razão social, CNPJ e e-mail só quando preenchidos, com escape de HTML', () => {
  const vazio = gerar()['index.html'];
  assert.doesNotMatch(vazio, /CNPJ|mailto:/);
  const cheio = gerar((c) => { c.razao_social = 'Empresa <b>"Teste"</b>'; c.cnpj = '00.000.000/0001-00'; c.email = 'contato@empresa.example'; })['index.html'];
  assert.match(cheio, /Empresa &lt;b&gt;&quot;Teste&quot;&lt;\/b&gt;/);
  assert.match(cheio, /CNPJ 00\.000\.000\/0001-00/);
  assert.match(cheio, /mailto:contato@empresa.example/);
});

test('JSON-LD é válido e não permite fechar a tag script', () => {
  const html = gerar((c) => { c.descritivo = 'Teste </script><script>alert(1)</script>'; })['index.html'];
  const bloco = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1];
  assert.doesNotMatch(bloco, /<\/script/i);
  const dados = JSON.parse(bloco);
  assert.equal(dados['@type'], 'ProfessionalService');
  assert.equal(dados.telephone, '+5581991239087');
  assert.ok(!('email' in dados) && !('taxID' in dados));
});

test('perguntas: cinco, a primeira com três passos; diagnóstico gratuito; nenhum valor ou prazo inventado', () => {
  const itens = textosBase().perguntas.itens;
  assert.equal(itens.length, 5);
  assert.equal(itens[0].passos.length, 3);
  assert.match(itens[0].pergunta, /diagnóstico gratuito/);
  assert.match(itens.map((i) => i.pergunta).join('|'), /Quanto custa[\s\S]*Quanto tempo[\s\S]*seguir adiante[\s\S]*porte/);
  assert.doesNotMatch(JSON.stringify(itens), /R\$|\d|garanti|semanas|\bdias\b|\bmeses\b/i);
});

test('validação da configuração', () => {
  assert.throws(() => validarConfig({ ...configBase(), whatsapp: '81 99123-9087' }), /whatsapp/);
  assert.throws(() => validarConfig({ ...configBase(), url_site: 'http://site.com/' }), /url_site/);
  assert.throws(() => validarConfig({ ...configBase(), mensagens: { ...configBase().mensagens, formulario: 'Olá' } }), /\{nome\}/);
  assert.doesNotThrow(() => validarConfig(configBase()));
  assert.equal(formatarTelefone('5581991239087'), '(81) 99123-9087');
});

test('motor de modelos: escape, blocos e variável inexistente', () => {
  const r = (modelo, dados) => renderizar(compilar(modelo), [dados], { origem: 'teste', parcial: () => [] });
  assert.equal(r('{{a}}|{{{a}}}', { a: '<i>' }), '&lt;i&gt;|<i>');
  assert.equal(r('{{#se x}}sim{{senao}}não{{/se}}', { x: [] }), 'não');
  assert.equal(r('{{#cada l}}{{@numero}}{{.}};{{/cada}}', { l: ['a', 'b'] }), '1a;2b;');
  assert.throws(() => r('{{inexistente}}', {}), /inexistente/);
  assert.throws(() => compilar('{{#se a}}sem fim'), /não foi fechado/);
});

test('JavaScript do site tem sintaxe válida e nenhum caractere invisível em JS e CSS', async () => {
  const { execFileSync } = await import('node:child_process');
  for (const arq of ['js/formulario.js', 'js/faixa.js', 'js/painel.js', 'js/leitor.js']) execFileSync(process.execPath, ['--check', join(RAIZ, arq)]);
  for (const arq of ['js/formulario.js', 'js/faixa.js', 'js/painel.js', 'js/leitor.js', 'css/marca.css', 'css/estilo.css']) {
    const texto = readFileSync(join(RAIZ, arq), 'utf8');
    assert.doesNotMatch(texto, /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFEFF]/, `${arq}: caractere invisível`);
  }
});

const metaRobots = (html) => [...html.matchAll(/<meta name="robots" content="([^"]+)"/g)].map((m) => m[1]);

test('indexar false (pré-divulgação): noindex em tudo, sem canonical, sem URL no sitemap nem linha Sitemap', () => {
  const saida = gerar((c) => { c.indexar = false; });
  for (const nome of ['index.html', 'privacidade.html', '404.html']) {
    assert.deepEqual(metaRobots(saida[nome]), ['noindex'], nome);
    assert.doesNotMatch(saida[nome], /rel="canonical"/, nome);
  }
  assert.match(saida['robots.txt'], /^User-agent: \*\nAllow: \/$/m);
  assert.doesNotMatch(saida['robots.txt'], /Disallow|Sitemap/);
  assert.match(saida['sitemap.xml'], /<urlset [^>]+>[\s\S]*<\/urlset>/);
  assert.doesNotMatch(saida['sitemap.xml'], /<loc>|<url>/);
});

test('indexar true: páginas indexáveis com canonical, sitemap e linha Sitemap; 404 continua fora', () => {
  const saida = gerar((c) => { c.indexar = true; });
  const url = configBase().url_site;
  for (const [nome, caminho] of [['index.html', '/'], ['privacidade.html', '/privacidade']]) {
    assert.deepEqual(metaRobots(saida[nome]), ['index, follow'], nome);
    assert.ok(saida[nome].includes(`<link rel="canonical" href="${url}${caminho}">`), nome);
  }
  assert.deepEqual(metaRobots(saida['404.html']), ['noindex']);
  assert.doesNotMatch(saida['404.html'], /rel="canonical"/);
  assert.ok(saida['robots.txt'].includes(`Sitemap: ${url}/sitemap.xml`));
  assert.equal((saida['sitemap.xml'].match(/<loc>/g) || []).length, 2);
});

test('indexar precisa ser true ou false de verdade (texto "false" é erro)', () => {
  assert.throws(() => validarConfig({ ...configBase(), indexar: 'false' }), /indexar/);
  const semChave = configBase();
  delete semChave.indexar;
  assert.throws(() => validarConfig(semChave), /indexar/);
});

test('o nome completo vem no título, no og:site_name, no rodapé e no JSON-LD; nenhuma página restringe o porte', () => {
  const saida = gerar();
  const completo = configBase().nome_completo;
  const idx = saida['index.html'];
  assert.match(idx, /<title>Alinha Processos e Sistemas \| Consultoria em Caruaru-PE<\/title>/);
  const PORTE = /pequenas e médias|pequenas empresas|médias empresas|\bPMEs?\b|grandes empresas|somente empresas|apenas empresas/i;
  for (const nome of ['index.html', 'privacidade.html', '404.html']) {
    assert.ok(saida[nome].includes(`<meta property="og:site_name" content="${completo}">`), `${nome}: og:site_name`);
    assert.ok(new RegExp(`<title>[^<]*${completo}[^<]*</title>`).test(saida[nome]), `${nome}: título`);
    assert.doesNotMatch(saida[nome], PORTE, `${nome}: restringe ou cita o porte`);
  }
  assert.match(idx, /<footer[\s\S]*<span translate="no">Alinha Processos e Sistemas<\/span>[\s\S]*<\/footer>/);
  const ld = JSON.parse(idx.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(ld.name, completo);
  assert.doesNotMatch(JSON.stringify(ld), /pequenas|médias|\bPMEs?\b|audience|porte/i);
  assert.doesNotMatch(JSON.stringify(textosBase()) + JSON.stringify(configBase()), PORTE);
  // O Rafael não aparece no rodapé; a identificação do responsável fica só no aviso de privacidade.
  assert.doesNotMatch(saida['index.html'], /<footer[\s\S]*Rafael[\s\S]*<\/footer>/);
  assert.doesNotMatch(saida['404.html'], /<footer[\s\S]*Rafael[\s\S]*<\/footer>/);
});

test('theme-color igual à cor do cabeçalho (Grafite, --cor-escuro) em marca.css', () => {
  const grafite = readFileSync(join(RAIZ, 'css/marca.css'), 'utf8').match(/--cor-escuro:\s*(#[0-9a-f]{6})/i)[1];
  assert.ok(gerar()['index.html'].toLowerCase().includes(`<meta name="theme-color" content="${grafite}">`));
});

test('título do topo: texto revisado, uma expressão em destaque, sem texto gerado por CSS', () => {
  const html = gerar()['index.html'];
  const h1 = html.match(/<h1 id="topo-titulo">([\s\S]*?)<\/h1>/)[1];
  assert.equal(h1.replace(/<[^>]+>/g, ''), 'Se você desligar o celular por um dia, o que para na sua empresa?');
  assert.match(h1, /<span class="destaque">o que para<\/span>/);
  const css = readFileSync(join(RAIZ, 'css/estilo.css'), 'utf8');
  assert.match(css, /\.topo h1 \.destaque \{ color: var\(--cor-destaque\); \}/);
  assert.doesNotMatch(css, /\.destaque::(before|after)/);
});

test('marcarDestaques: cada destaque precisa aparecer exatamente uma vez no título', () => {
  assert.throws(() => marcarDestaques('Um processo e outro processo', ['processo']), /exatamente uma vez/);
  assert.throws(() => marcarDestaques('Sem a palavra', ['processo']), /exatamente uma vez/);
  assert.equal(marcarDestaques('A & B', []), 'A &amp; B');
});

test('cabeçalho escuro: Grafite liso, logo para fundo escuro, links claros e foco em Sol', () => {
  const html = gerar()['index.html'];
  const cab = html.match(/<header class="cabecalho">[\s\S]*?<\/header>/)[0];
  assert.match(cab, /\/img\/marca\/assinatura-horizontal-cor-escuro\.svg/);
  assert.doesNotMatch(cab, /alinha-horizontal-(claro|escuro)/);
  const css = readFileSync(join(RAIZ, 'css/estilo.css'), 'utf8');
  assert.match(css, /\.cabecalho \{[^}]*background: var\(--cor-escuro\);/);
  assert.match(css, /\.cabecalho :focus-visible \{ outline-color: var\(--cor-sol\); \}/);
  assert.match(css, /\.menu__lista a \{[^}]*color: var\(--cor-sobre-escuro\)/);
  assert.match(css, /\.menu__lista \.menu__contato:hover \{ background: var\(--cor-sobre-escuro\); color: var\(--cor-marca\)/);
});

test('ritmo de fundos: topo branco, impacto em névoa com painel ameixa, metodologia na faixa ameixa, método em névoa, sobre em lilás, final em ameixa', () => {
  const html = gerar()['index.html'];
  assert.match(html, /<section id="impacto" class="secao impacto"/);
  assert.match(html, /<section id="fluxogramas" class="secao secao--escura exemplo"/);
  assert.equal((html.match(/class="secao secao--escura/g) || []).length, 1, 'uma só faixa escura no meio da página');
  const css = readFileSync(join(RAIZ, 'css/estilo.css'), 'utf8');
  assert.match(css, /\.sobre \{ background: var\(--cor-marca-suave\);/);
  assert.match(css, /\.topo \{ background-color: var\(--cor-superficie\); \}/);
  assert.match(css, /\.metodo \{ background-color: var\(--cor-fundo\); \}/);
  assert.match(html.match(/<div class="impacto__painel">[\s\S]*?<\/section>/)[0], /class="botao botao--sol" href="https:\/\/wa\.me\/[^"]+" data-origem="impacto"/);
});

test('tema claro permanente: meta only light antes dos estilos, color-scheme no CSS, fundos brancos e nenhum caminho de tema escuro', () => {
  const saida = gerar();
  for (const nome of ['index.html', 'privacidade.html', '404.html']) {
    const head = saida[nome].match(/<head>[\s\S]*<\/head>/)[0];
    assert.ok(head.includes('<meta name="color-scheme" content="only light">'), nome);
    assert.ok(head.indexOf('name="color-scheme"') < head.indexOf('rel="stylesheet"'), `${nome}: a meta vem antes dos estilos`);
    assert.equal((head.match(/name="theme-color"/g) || []).length, 1, `${nome}: um theme-color, sem media`);
    assert.doesNotMatch(head, /theme-color"[^>]*media=/);
  }
  const css = readFileSync(join(RAIZ, 'css/estilo.css'), 'utf8') + readFileSync(join(RAIZ, 'css/marca.css'), 'utf8');
  assert.match(css, /:root \{ color-scheme: only light; \}/);
  assert.match(css, /html \{ background-color: var\(--cor-superficie\); color: var\(--cor-texto\);/);
  assert.match(css, /body \{[^}]*background: var\(--cor-superficie\);/);
  assert.match(css, /main \{ background-color: var\(--cor-superficie\); color: var\(--cor-texto\); \}/);
  assert.match(readFileSync(join(RAIZ, 'css/marca.css'), 'utf8'), /--superficie: #ffffff;/);
  assert.match(css, /\.campo input, \.campo textarea \{[^}]*background: var\(--cor-superficie\)/);
  const js = ['formulario', 'faixa', 'desenho-topo', 'linha-tempo', 'painel', 'leitor', 'barra-fixa'].map((n) => readFileSync(join(RAIZ, `js/${n}.js`), 'utf8')).join('\n');
  const tudo = css + js + Object.values(saida).join('\n');
  assert.doesNotMatch(tudo, /prefers-color-scheme|data-tema|data-theme|localStorage|sessionStorage|tema-escuro|modo-escuro|\.dark\b|color-scheme: dark|color-scheme: light dark/i);
});

test('negrito: escape antes do destaque, um <strong> por trecho marcado e asterisco sem par interrompe a geração', () => {
  assert.equal(negrito('A **b & c**.'), 'A <strong>b &amp; c</strong>.');
  assert.equal(negrito('<i>'), '&lt;i&gt;');
  assert.throws(() => negrito('A **b.'), /sem par/);
  assert.throws(() => gerar(() => {}, (t) => { t.topo.paragrafos[0] = 'Texto **sem fim.'; }), /sem par/);
  const html = gerar()['index.html'];
  const p2 = html.match(/<div class="topo__sub barra">\s*<p>[\s\S]*?<\/p>\s*<p>([\s\S]*?)<\/p>/)[1];
  assert.equal((p2.match(/<strong>/g) || []).length, 1);
  assert.match(p2, /<strong>O processo que você aprova no fluxograma, eu entrego funcionando no sistema\.<\/strong>/);
  const fecho = html.match(/<p class="impacto__fecho">([\s\S]*?)<\/p>/)[1];
  assert.equal(fecho.replace(/<strong>perde margem e tempo de gestão<\/strong>/, ''), fecho.replace(/<\/?strong>/g, '').replace('perde margem e tempo de gestão', ''));
  assert.doesNotMatch(html.match(/<div class="impacto__painel">[\s\S]*?<\/p>/)[0], /<p class="impacto__fecho"><strong>/);
});

test('aviso de privacidade: texto da etapa 1, minuta só em comentário e sem fornecedores da etapa 2', () => {
  const html = gerar()['privacidade.html'];
  const visivel = html.replace(/<!--[\s\S]*?-->/g, '');
  assert.match(html, /<!-- Minuta para revisão jurídica, etapa 1[\s\S]*?-->/);
  assert.doesNotMatch(visivel, /Minuta para revisão/);
  assert.match(visivel, /No momento, não utilizamos assistente virtual nem inteligência artificial/);
  assert.doesNotMatch(html, /Anthropic|Supabase|Claude/);
  assert.equal((visivel.match(/<h2>/g) || []).length, 11);
});

test('data por extenso usa "1º" no primeiro dia do mês', () => {
  assert.match(gerar((c) => { c.data_atualizacao = '2026-12-01'; })['privacidade.html'], /Última atualização: 1º de dezembro de 2026\./);
  assert.match(gerar((c) => { c.data_atualizacao = '2027-01-15'; })['privacidade.html'], /Última atualização: 15 de janeiro de 2027\./);
});

// ---------- Missão 10: texto aprovado ----------
test('estrutura: nove seções na ordem do texto, menu mantido, sem legenda na abertura nem assinatura na faixa de logos', () => {
  const html = gerar()['index.html'];
  const ids = [...html.matchAll(/<section id="([a-z]+)"/g)].map((m) => m[1]).filter((i) => !/^fase/.test(i));
  assert.deepEqual(ids, ['topo', 'logos', 'impacto', 'servicos', 'fluxogramas', 'metodo', 'sobre', 'perguntas', 'contato']);
  assert.doesNotMatch(html, /topo__legenda/);
  assert.deepEqual([...html.matchAll(/class="menu__item"><a href="#([^"]+)"/g)].map((m) => m[1]), ['servicos', 'metodo', 'sobre', 'perguntas']);
  assert.match(html, /<a class="menu__contato" href="#contato">Contato<\/a>/);
  assert.doesNotMatch(html, /id="problema"|id="exemplo"/);
  const logos = html.match(/<section id="logos"[\s\S]*?<\/section>/)[0];
  assert.match(logos, /<h2 id="logos-titulo" class="logos__titulo">Algumas empresas que confiam no meu trabalho<\/h2>/);
  assert.doesNotMatch(logos, /logos__assinatura|por Rafael Albuquerque|Do papel ao sistema/);
  assert.equal((html.match(/Do papel ao sistema<\/p>/g) || []).length, 1, 'a assinatura aparece só no rodapé');
});

test('impacto: cartão editorial com título, autoria, data, citação literal e botão do leitor; cinco itens; fecho com um destaque', () => {
  const html = gerar()['index.html'];
  const secao = html.match(/<section id="impacto"[\s\S]*?<\/section>/)[0];
  const c = textosBase().impacto.citacao;
  assert.match(secao, /<h2 id="impacto-titulo">Sua equipe precisa de autonomia para conduzir a operação<\/h2>/);
  const cartao = secao.match(/<article class="materia"[\s\S]*?<\/article>/)[0];
  assert.ok(cartao.includes(`<h3 id="materia-titulo" class="materia__titulo">${c.materia}</h3>`));
  assert.match(cartao, /Paulo Rogério Magri · ABES · <time datetime="2026-09-15">15\/09\/2026<\/time>/);
  assert.ok(cartao.includes(`<blockquote class="citacao__trecho" cite="${c.url}">`));
  const botao = cartao.match(/<button [^>]*data-leitor-abrir[^>]*>[\s\S]*?<\/button>/)[0];
  assert.match(botao, /type="button" class="botao botao--materia"/);
  assert.match(botao, /aria-haspopup="dialog"/);
  assert.match(botao, /commandfor="leitor-materia" command="show-modal"/);
  assert.match(botao, /Ler o resumo da matéria<\/button>$/, 'modo resumo: a íntegra está bloqueada pela ABES');
  assert.match(cartao, /<p class="apoio">A leitura abre aqui mesmo\.<\/p>/);
  assert.doesNotMatch(secao, /target="_blank"|<a href="https:\/\/abes/);
  assert.ok(c.trecho.split(/\s+/).length <= 20);
  assert.equal(secao.match(/<ul class="sinais">[\s\S]*?<\/ul>/)[0].match(/<li>/g).length, 5);
  assert.match(secao, /Conte quais decisões da equipe ainda precisam passar por você\./);
  assert.throws(() => gerar(() => {}, (t) => { t.impacto.citacao.url = 'http://abes.org.br/x'; }), /citacao\.url/);
  assert.throws(() => gerar(() => {}, (t) => { t.impacto.citacao.trecho = 'a '.repeat(21); }), /20 palavras/);
});

test('leitor: diálogo com título, autoria, Fechar, aviso, citação e Resumo da Alinha; nenhum quadro externo no modo resumo', () => {
  const html = gerar()['index.html'];
  const leitor = html.match(/<dialog class="leitor"[\s\S]*?<\/dialog>/)[0];
  assert.ok(html.indexOf('<dialog') > html.indexOf('</main>'), 'fora do conteúdo principal');
  assert.match(leitor, /id="leitor-materia" aria-labelledby="leitor-titulo" data-leitor>/);
  assert.doesNotMatch(leitor, /data-integra|<iframe|leitor__moldura/);
  assert.match(leitor, /<h2 id="leitor-titulo" class="leitor__titulo">O custo invisível da falta de processos: quanto sua empresa perde sem perceber\?<\/h2>/);
  assert.match(leitor, /<p class="leitor__meta">Paulo Rogério Magri · ABES · <time datetime="2026-09-15">15\/09\/2026<\/time><\/p>/);
  assert.equal((leitor.match(/<button /g) || []).length, 1, 'a barra tem uma única ação');
  assert.match(leitor, /<button type="button" class="leitor__fechar"[^>]*>Fechar<\/button>/);
  assert.match(leitor, /<div class="leitor__corpo" tabindex="0" role="region" aria-labelledby="leitor-titulo" data-leitor-corpo>/);
  const ordem = ['A íntegra está indisponível neste leitor.', 'um custo silencioso', 'Resumo da Alinha', 'Paulo Rogério Magri relaciona o retrabalho'].map((t) => leitor.indexOf(t));
  assert.ok(ordem.every((i, k) => i > 0 && (k === 0 || i > ordem[k - 1])), 'aviso, citação, título e síntese, nessa ordem');
  // O texto local é a síntese própria, não uma cópia da matéria.
  assert.doesNotMatch(textosBase().impacto.leitor.sintese, /“|”|"/);
});

test('leitor no modo íntegra: exige frame-src da ABES na CSP e só então gera o quadro sob demanda', () => {
  const integra = (t) => { t.impacto.leitor.modo = 'integra'; };
  assert.throws(() => gerar(() => {}, integra), /frame-src https:\/\/abes\.org\.br/);
  assert.throws(() => gerar(() => {}, (t) => { t.impacto.leitor.modo = 'outro'; }), /resumo" ou "integra/);
  const raizTemp = mkdtempSync(join(tmpdir(), 'alinha-'));
  try {
    cpSync(RAIZ, raizTemp, { recursive: true, filter: (o) => !/[\\/](\.git|node_modules|capturas)([\\/]|$)/.test(o) });
    const csp = readFileSync(join(raizTemp, '_headers'), 'utf8').replace("object-src 'none';", "object-src 'none'; frame-src https://abes.org.br;");
    writeFileSync(join(raizTemp, '_headers'), csp);
    const textos = textosBase();
    integra(textos);
    const html = gerarSite({ raiz: raizTemp, textos }).arquivos['index.html'];
    const leitor = html.match(/<dialog class="leitor"[\s\S]*?<\/dialog>/)[0];
    assert.match(leitor, /data-integra="https:\/\/abes\.org\.br\/o-custo-invisivel/);
    assert.match(leitor, /<div class="leitor__moldura" data-leitor-moldura><\/div>/);
    assert.doesNotMatch(leitor, /<iframe/, 'o quadro só nasce no clique (js/leitor.js)');
    assert.doesNotMatch(leitor, /A íntegra está indisponível/);
    assert.match(html, /Ler a matéria da ABES<\/button>/);
  } finally {
    rmSync(raizTemp, { recursive: true, force: true });
  }
  const js = readFileSync(join(RAIZ, 'js/leitor.js'), 'utf8').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
  assert.match(js, /setAttribute\('sandbox', 'allow-scripts allow-same-origin allow-forms'\)/);
  assert.doesNotMatch(js, /allow-top-navigation|allow-popups|window\.open/);
  assert.match(js, /showModal\(\)/);
  assert.match(js, /addEventListener\('close'/);
  assert.match(js, /focus\(\{ preventScroll: true \}\)/);
  assert.match(readFileSync(join(RAIZ, '_headers'), 'utf8'), /default-src 'self';/, 'sem frame-src: no modo resumo nenhum quadro externo é permitido');
});

test('serviços: seis, cada um com problema e benefício na primeira pessoa e o rótulo "Solução"', () => {
  const itens = textosBase().servicos.itens;
  assert.equal(itens.length, 6);
  for (const i of itens) {
    assert.ok(i.texto && i.solucao, i.titulo);
    assert.match(i.texto, /^Eu /, `${i.titulo}: ação na primeira pessoa`);
  }
  const html = gerar()['index.html'];
  assert.equal((html.match(/<p class="cartao__solucao"><span class="cartao__rotulo">Solução<\/span> /g) || []).length, 6);
  assert.doesNotMatch(html.match(/<section id="servicos"[\s\S]*?<\/section>/)[0], />Entrega</);
  assert.match(html, /<h2 id="servicos-titulo">O que eu resolvo na sua empresa<\/h2>/);
});

test('sem "sete etapas" no site nem no CLAUDE.md', () => {
  const RE = /sete etapas|\b7 etapas/i;
  for (const [nome, html] of Object.entries(gerar())) assert.doesNotMatch(html, RE, nome);
  const claude = join(RAIZ, '..', 'CLAUDE.md');
  if (existsSync(claude)) assert.doesNotMatch(readFileSync(claude, 'utf8'), RE);
});

test('SEO: title de até 60 caracteres e description de até 155, iguais em og e JSON-LD', () => {
  const html = gerar()['index.html'];
  const title = html.match(/<title>([^<]+)<\/title>/)[1];
  const desc = html.match(/<meta name="description" content="([^"]+)"/)[1];
  assert.ok(title.length <= 60, `title ${title.length}`);
  assert.ok(desc.length <= 155, `description ${desc.length}`);
  assert.ok(html.includes(`<meta property="og:title" content="${title}">`));
  assert.ok(html.includes(`<meta property="og:description" content="${desc}">`));
  assert.equal(JSON.parse(html.match(/ld\+json">([\s\S]*?)<\/script>/)[1]).description, desc);
});

test('aviso de privacidade: o <main> não mudou (SHA-256 do site no ar)', () => {
  const main = gerar()['privacidade.html'].match(/<main[\s\S]*?<\/main>/)[0];
  assert.equal(createHash('sha256').update(main).digest('hex'), 'c3fc6807c2b6bd116df5e8f523768ad77245194223aaaa7283573c71e4881c6a');
});

test('texto aprovado: cada título, parágrafo, item e link aparece literalmente na página', { skip: !existsSync(TEXTO_APROVADO) }, () => {
  const r = conferir(readFileSync(TEXTO_APROVADO, 'utf8'), gerar()['index.html']);
  assert.deepEqual(r.faltando, []);
  assert.deepEqual(r.hrefsFaltando, []);
  assert.deepEqual(r.atributosFaltando, [], 'descrição do monitor e URL da matéria');
  assert.deepEqual(r.negritosFaltando, [], 'trecho marcado sem <strong>');
  assert.deepEqual(r.negritosSobrando, [], '<strong> fora dos trechos marcados');
  assert.ok(r.total > 100, `só ${r.total} fragmentos`);
});

test('conferência literal acusa parágrafo trocado e link ausente', () => {
  const r = conferir('# Um título\n\nTexto [matéria](https://exemplo.org/a) aqui.\n', '<h1>Um título</h1><p>Texto outro aqui.</p>');
  assert.deepEqual(r.faltando, ['Texto matéria aqui.']);
  assert.deepEqual(r.hrefsFaltando, ['https://exemplo.org/a']);
});

test('pendências de confirmação: lista presente em textos.json, registro em docs/pendencias-cro.md e nenhum marcador na página', () => {
  const dados = textosBase();
  assert.ok(Array.isArray(dados._confirmar) && dados._confirmar.length >= 5);
  for (const [nome, html] of Object.entries(gerar())) assert.doesNotMatch(html, /CONFIRMAR/, `${nome}: marcador interno vazou`);
  const doc = join(RAIZ, '..', 'docs', 'pendencias-cro.md');
  if (existsSync(doc)) assert.match(readFileSync(doc, 'utf8'), /CONFIRMAR/);
});

test('rodapé: inteiro na ameixa mais escura, sem faixa de outra cor e sem linha divisória; emenda com o fechamento', () => {
  const html = gerar()['index.html'];
  const rodape = html.match(/<footer[\s\S]*<\/footer>/)[0];
  assert.match(rodape, /<div class="rodape__faixa">\s*<div class="envoltorio">\s*<p class="rodape__direitos">© 2026 <span translate="no">Alinha Processos e Sistemas<\/span><\/p>/);
  const css = readFileSync(join(RAIZ, 'css/estilo.css'), 'utf8');
  const direitos = css.match(/\.rodape__direitos \{[^}]*\}/)[0];
  assert.doesNotMatch(direitos, /border/, 'sem linha divisória acima do copyright');
  assert.doesNotMatch(css.match(/\.rodape__faixa \{[^}]*\}/)[0], /background|border/);
  assert.match(css, /\.rodape \{ background: var\(--cor-escuro-fundo\);/);
  assert.match(css, /\.final \{\n  background:[\s\S]*?var\(--cor-escuro-fundo\) 100%\);/, 'o degradê do fechamento termina na cor do rodapé');
  assert.doesNotMatch(css.match(/\.final \{\n  position[^}]*\}/)[0], /border/);
});

test('final: título novo; formulário irmão do texto, aberto no HTML, instrução antes dos campos e "Aguardo sua mensagem." logo abaixo do botão', () => {
  const html = gerar()['index.html'];
  const secao = html.match(/<section id="contato"[\s\S]*?<\/section>/)[0];
  assert.match(secao, /<h2 id="contato-titulo" class="barra">Descubra como sua empresa pode ser mais autônoma<\/h2>/);
  assert.match(secao, /<\/div>\s*(\{\{.*?\}\}\s*)?<details class="formulario-caixa" open>/);
  assert.match(secao, /<summary class="formulario-caixa__resumo">Me envie uma mensagem pelo WhatsApp<\/summary>/);
  const form = secao.match(/<form[\s\S]*?<\/form>/)[0];
  const instrucao = form.indexOf('Preencha os campos abaixo para personalizar sua mensagem. Ao continuar, ela estará pronta no WhatsApp para você revisar e me enviar.');
  assert.ok(instrucao > 0 && instrucao < form.indexOf('id="campo-nome"'), 'instrução antes dos campos');
  assert.match(form, /aria-describedby="formulario-instrucao"/);
  assert.match(form, /Abrir mensagem no WhatsApp<\/button>\s*<p class="formulario__aguardo">Aguardo sua mensagem\.<\/p>\s*<\/form>/);
  assert.doesNotMatch(form, /campo__dica|Uma frase basta/);
  const js = readFileSync(join(RAIZ, 'js/formulario.js'), 'utf8');
  assert.match(js, /min-width: 60rem/);
  assert.match(js, /encodeURIComponent\(texto\)/);
  assert.equal((js.match(/encodeURIComponent/g) || []).length, 1, 'a mensagem é codificada uma única vez');
  const css = readFileSync(join(RAIZ, 'css/estilo.css'), 'utf8');
  assert.match(css, /@media \(min-width: 60rem\) \{\s*\.final__grade \{ grid-template-columns/);
});

test('formulário: a limpeza mantém acentos, & e quebras de linha na caixa de texto e junta espaços nos campos de uma linha', async () => {
  const { runInNewContext } = await import('node:vm');
  const js = readFileSync(join(RAIZ, 'js/formulario.js'), 'utf8');
  const corpo = js.slice(js.indexOf('var CONTROLE'), js.indexOf('function marcarErro'));
  const limpar = runInNewContext(`${corpo}; limpar`);
  assert.equal(limpar('  Ana   Lúcia\nSá ', 80, false), 'Ana Lúcia Sá');
  assert.equal(limpar('Linha 1 & mais\r\n\r\n\r\n\nLinha   2\u200B\nção', 500, true), 'Linha 1 & mais\n\nLinha 2\nção');
  const texto = 'Olá! Meu nome é Zé & Cia.\nO que eu gostaria de melhorar: estoque\n\nprazo';
  assert.equal(decodeURIComponent(encodeURIComponent(texto)), texto);
});

