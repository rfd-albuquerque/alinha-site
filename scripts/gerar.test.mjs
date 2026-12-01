// Testes do gerador. Rode: node --test scripts/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gerarSite, validarConfig, formatarTelefone, compilar, renderizar } from './gerar.mjs';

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

test('três botões de WhatsApp, cada um com a mensagem aprovada e a origem certa', () => {
  const html = gerar()['index.html'];
  const config = configBase();
  const links = [...html.matchAll(/<a [^>]*href="(https:\/\/wa\.me\/[^"]+)"[^>]*data-origem="([a-z]+)"/g)];
  assert.equal(links.length, 3);
  const porOrigem = Object.fromEntries(links.map(([, href, origem]) => [origem, decodificarEntidades(href)]));
  for (const origem of ['topo', 'meio', 'final']) {
    const url = new URL(porOrigem[origem]);
    assert.equal(url.pathname, `/${config.whatsapp}`);
    assert.equal(url.searchParams.get('text'), config.mensagens[origem]);
  }
  assert.match(porOrigem.topo, /Ol%C3%A1!%20Vi%20sua%20p%C3%A1gina/);
});

test('um único h1 e todas as âncoras internas existem', () => {
  const html = gerar()['index.html'];
  assert.equal((html.match(/<h1[\s>]/g) || []).length, 1);
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, 'id repetido');
  for (const [, alvo] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(alvo), `âncora sem destino: #${alvo}`);
  for (const [, alvo] of html.matchAll(/href="#([^"]+)"|<use href="#([^"]+)"/g)) if (alvo) assert.ok(ids.includes(alvo));
});

test('sem script ou estilo inline e sem recurso externo', () => {
  for (const [nome, html] of Object.entries(gerar())) {
    if (!nome.endsWith('.html')) continue;
    assert.doesNotMatch(html, /\sstyle=/, `${nome}: atributo style`);
    assert.doesNotMatch(html, /<style/, `${nome}: bloco style`);
    assert.doesNotMatch(html, /\son[a-z]+=/i, `${nome}: manipulador inline`);
    for (const [, tipo, corpo] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
      if (corpo.trim()) assert.match(tipo, /application\/ld\+json/, `${nome}: script inline executável`);
    }
    for (const [, url] of html.matchAll(/\s(?:src|href)="(https?:[^"]+)"/g)) {
      assert.ok(url.startsWith('https://wa.me/') || url.startsWith(configBase().url_site), `${nome}: recurso externo ${url}`);
    }
  }
});

test('faixa de logos oculta sem logo autorizado e visível com autorização', () => {
  assert.doesNotMatch(gerar()['index.html'], /id="logos"/);
  assert.doesNotMatch(gerar((c) => { c.mostrar_logos = true; })['index.html'], /id="logos"/);
  const semAutorizacao = gerar((c) => { c.mostrar_logos = true; c.logos = [{ nome: 'Empresa X', arquivo: 'img/logos/x.svg' }]; });
  assert.doesNotMatch(semAutorizacao['index.html'], /id="logos"/);
  const comAutorizacao = gerar((c) => {
    c.mostrar_logos = true;
    c.logos = [{ nome: 'Empresa X', arquivo: 'img/logos/x.svg', autorizado_por_escrito: true }];
  })['index.html'];
  assert.match(comAutorizacao, /id="logos"/);
  assert.match(comAutorizacao, /alt="Empresa X"/);
});

test('seção Sobre só aparece com a flag e a bio preenchida', () => {
  assert.doesNotMatch(gerar((c) => { c.mostrar_sobre = true; })['index.html'], /id="sobre"/);
  const html = gerar((c) => { c.mostrar_sobre = true; }, (t) => { t.sobre.paragrafos = ['Texto da bio.']; })['index.html'];
  assert.match(html, /id="sobre"/);
  assert.doesNotMatch(html, /sobre__foto/);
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

test('perguntas frequentes não falam de preço, prazo ou gratuidade', () => {
  const faq = JSON.stringify(textosBase().perguntas);
  assert.doesNotMatch(faq, /preço|\bvalor\b|custo|prazo|semanas|\bmeses\b|grátis|gratuit/i);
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
  execFileSync(process.execPath, ['--check', join(RAIZ, 'js/formulario.js')]);
  for (const arq of ['js/formulario.js', 'css/marca.css', 'css/estilo.css']) {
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

test('o nome aparece sempre completo no texto, e o público é pequenas e médias empresas', () => {
  const saida = gerar();
  for (const nome of ['index.html', 'privacidade.html', '404.html']) {
    // Nas páginas geradas, "Alinha" vem sempre acompanhado do descritor.
    assert.doesNotMatch(saida[nome], /Alinha(?! Processos e Sistemas)/, `${nome}: "Alinha" sem o descritor`);
    assert.doesNotMatch(saida[nome], /qualquer porte|grandes empresas|e grandes/i, nome);
  }
  assert.match(saida['index.html'], /<title>Consultoria em gestão de processos \| Alinha Processos e Sistemas<\/title>/);
  assert.match(saida['index.html'], /<footer[\s\S]*por Rafael Albuquerque[\s\S]*<\/footer>/);
});

test('theme-color igual à cor de fundo de marca.css', () => {
  const fundo = readFileSync(join(RAIZ, 'css/marca.css'), 'utf8').match(/--cor-fundo:\s*(#[0-9a-f]{6})/i)[1];
  assert.ok(gerar()['index.html'].includes(`<meta name="theme-color" content="${fundo}">`));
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
