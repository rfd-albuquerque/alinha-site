// Testes do gerador. Rode: node --test scripts/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gerarSite, validarConfig, formatarTelefone, compilar, renderizar, montarFaixa, ESPACO_LOGOS } from './gerar.mjs';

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

test('três botões de WhatsApp, a barra fixa do celular e o link do rodapé, cada um com a mensagem aprovada e a origem certa', () => {
  const html = gerar()['index.html'];
  const config = configBase();
  const links = [...html.matchAll(/<a [^>]*href="(https:\/\/wa\.me\/[^"]+)"[^>]*data-origem="([a-z]+)"/g)];
  assert.equal(links.length, 5);
  const porOrigem = Object.fromEntries(links.map(([, href, origem]) => [origem, decodificarEntidades(href)]));
  for (const origem of ['topo', 'meio', 'final', 'fixo']) {
    const url = new URL(porOrigem[origem]);
    assert.equal(url.pathname, `/${config.whatsapp}`);
    assert.equal(url.searchParams.get('text'), config.mensagens[origem]);
  }
  assert.match(porOrigem.topo, /Ol%C3%A1!%20Conheci%20a%20Alinha%20pelo%20site/);
  // O link do rodapé usa a mensagem do topo.
  assert.equal(new URL(porOrigem.rodape).searchParams.get('text'), config.mensagens.topo);
  assert.equal(new URL(porOrigem.rodape).pathname, `/${config.whatsapp}`);
  // A barra fixa do celular tem mensagem própria, diferente das demais, para medir a origem pelo texto.
  assert.notEqual(config.mensagens.fixo, config.mensagens.topo);
  assert.notEqual(config.mensagens.fixo, config.mensagens.final);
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
    // Nenhum recurso (src) vem de fora. Links (href) externos: só wa.me e as matérias citadas na seção impacto,
    // estas sempre em <a> com target="_blank" e rel="noopener noreferrer".
    for (const [, url] of html.matchAll(/\ssrc="(https?:[^"]+)"/g)) assert.fail(`${nome}: recurso externo ${url}`);
    const leituras = new Set(textosBase().impacto.cards.filter((c) => c.exibir).map((c) => c.url));
    for (const [tag, url] of html.matchAll(/<[a-z]+ [^>]*\shref="(https?:[^"]+)"[^>]*>/g)) {
      if (url.startsWith('https://wa.me/') || url.startsWith(configBase().url_site)) continue;
      assert.ok(leituras.has(url.replace(/&amp;/g, '&')), `${nome}: link externo não previsto ${url}`);
      assert.match(tag, /^<a [^>]*target="_blank"[^>]*rel="noopener noreferrer"/, `${nome}: link externo sem rel seguro`);
    }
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
  assert.doesNotMatch(css, /filter:/, 'logos não podem receber filtro');
});

test('configuração dos logos: medidas obrigatórias', () => {
  assert.throws(() => validarConfig({ ...configBase(), logos: [logoX({ altura_exibicao: 0 })] }), /altura_exibicao/);
  assert.throws(() => validarConfig({ ...configBase(), logos: [logoX({ arquivo: 'https://exemplo.com/x.png' })] }), /arquivo/);
});

test('botões: "Falar no WhatsApp" nos três pontos e "Abrir no WhatsApp" no formulário', () => {
  const html = gerar()['index.html'];
  const rotulos = [...html.matchAll(/<a [^>]*data-origem="(topo|meio|final)"[^>]*>(?:<svg[\s\S]*?<\/svg>)?([^<]+)<\/a>/g)].map((m) => [m[1], m[2].trim()]);
  assert.deepEqual(rotulos, [['topo', 'Falar no WhatsApp'], ['meio', 'Falar no WhatsApp'], ['final', 'Falar no WhatsApp']]);
  assert.match(html, /<button class="botao[^"]*" type="submit">[\s\S]*?Abrir no WhatsApp<\/button>/);
});

test('sem rótulo acima do h1 e sem caixa-alta forçada no CSS', () => {
  const html = gerar()['index.html'];
  assert.doesNotMatch(html, /class="rotulo"/);
  assert.doesNotMatch(readFileSync(join(RAIZ, 'css/estilo.css'), 'utf8'), /text-transform:\s*uppercase/);
});

test('como funciona: uma linha do tempo com as quatro fases e as etapas 1 a 7 em ordem', () => {
  const html = gerar()['index.html'];
  const metodo = html.match(/<section id="metodo"[\s\S]*?<\/section>\s*<\/div>\s*<\/div>\s*<\/section>/)[0];
  assert.equal((metodo.match(/class="linha-tempo"/g) || []).length, 1);
  assert.doesNotMatch(metodo, /class="regua"/);
  const fases = [...metodo.matchAll(/<h3 id="fase-\d"[^>]*>([^<]+)<span/g)].map((m) => m[1].trim());
  assert.doesNotMatch(metodo, /fase__marca/, 'os losangos antes dos nomes das fases saíram');
  assert.deepEqual(fases, ['Diagnóstico', 'Direção', 'Desenho', 'Implantação']);
  const numeros = [...metodo.matchAll(/<li class="etapa" value="(\d)">/g)].map((m) => Number(m[1]));
  assert.deepEqual(numeros, [1, 2, 3, 4, 5, 6, 7]);
});

test('exemplo de fluxo: rótulo "Exemplo" visível, dois desenhos com título e descrição, sem pessoa', () => {
  const html = gerar()['index.html'];
  const secao = html.match(/<section id="exemplo"[\s\S]*?<\/section>/)[0];
  assert.ok(html.indexOf('id="metodo"') < html.indexOf('id="exemplo"') && html.indexOf('id="exemplo"') < html.indexOf('id="perguntas"'));
  assert.match(secao, /<p class="etiqueta">Exemplo de fluxo BPMN<\/p>/);
  const svgs = [...secao.matchAll(/<svg class="fluxo fluxo--(vertical|horizontal)"[^>]*role="img" aria-labelledby="([^"]+)"[^>]*>([\s\S]*?)<\/svg>/g)];
  assert.deepEqual(svgs.map((m) => m[1]), ['vertical', 'horizontal']);
  for (const [, , rotulos, corpo] of svgs) {
    const [titulo, desc] = rotulos.split(' ');
    assert.match(corpo, new RegExp(`<title id="${titulo}">[^<]{10,}</title>`));
    assert.match(corpo, new RegExp(`<desc id="${desc}">[^<]{80,}</desc>`));
  }
  const semRodape = html.replace(/<footer[\s\S]*<\/footer>/, '');
  assert.doesNotMatch(semRodape, /Rafael/, 'o nome pessoal só aparece no rodapé');
});

test('regimentos e minutas: cartão curto e aviso completo no FAQ', () => {
  const t = textosBase();
  const cartao = t.servicos.itens.find((i) => i.icone === 'regimento');
  assert.match(cartao.texto, /advogado/);
  assert.match(JSON.stringify(t.perguntas), /não substitui assessoria jurídica/);
  const destaques = t.servicos.itens.filter((i) => i.destaque).map((i) => i.titulo);
  assert.deepEqual(destaques, ['Mapeamento de processos e fluxos BPMN','Sistemas e automações sob medida']);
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
  execFileSync(process.execPath, ['--check', join(RAIZ, 'js/faixa.js')]);
  for (const arq of ['js/formulario.js', 'js/faixa.js', 'css/marca.css', 'css/estilo.css']) {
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
  assert.match(idx, /<title>Consultoria em gestão de processos e sistemas sob medida \| Alinha Processos e Sistemas<\/title>/);
  const PORTE = /pequenas e médias|pequenas empresas|médias empresas|\bPMEs?\b|qualquer porte|grandes empresas|porte de empresa/i;
  for (const nome of ['index.html', 'privacidade.html', '404.html']) {
    assert.ok(saida[nome].includes(`<meta property="og:site_name" content="${completo}">`), `${nome}: og:site_name`);
    assert.ok(saida[nome].includes(`| ${completo}</title>`), `${nome}: título`);
    assert.doesNotMatch(saida[nome], PORTE, `${nome}: restringe ou cita o porte`);
  }
  assert.match(idx, /<footer[\s\S]*<span translate="no">Alinha Processos e Sistemas<\/span>[\s\S]*<\/footer>/);
  const ld = JSON.parse(idx.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(ld.name, completo);
  assert.doesNotMatch(JSON.stringify(ld), /pequenas|médias|\bPMEs?\b|audience|porte/i);
  // Textos da Alinha. Os títulos das matérias citadas (impacto.cards[].titulo_materia) são metadados de terceiros,
  // não aparecem na página e ficam como publicados (um deles fala em "pequenas empresas").
  const textosAlinha = textosBase();
  textosAlinha.impacto.cards.forEach((c) => { delete c.titulo_materia; });
  assert.doesNotMatch(JSON.stringify(textosAlinha) + JSON.stringify(configBase()), PORTE);
  assert.doesNotMatch(saida['index.html'], /titulo_materia|Concentração do conhecimento e continuidade/, 'título da matéria não é renderizado');
  // O Rafael não aparece no rodapé; a identificação do responsável fica só no aviso de privacidade.
  assert.doesNotMatch(saida['index.html'], /<footer[\s\S]*Rafael[\s\S]*<\/footer>/);
  assert.doesNotMatch(saida['404.html'], /<footer[\s\S]*Rafael[\s\S]*<\/footer>/);
});

test('exemplo de fluxo: os rótulos do desenho são os da fonte oficial, nos dois desenhos', () => {
  const html = gerar()['index.html'];
  const svgs = [...html.matchAll(/<svg class="fluxo fluxo--(?:vertical|horizontal)"[\s\S]*?<\/svg>/g)];
  assert.equal(svgs.length, 2);
  const esperados = ['RH', 'Gestor da área', 'Contratação aprovada', 'Receber documentos', 'Documentos completos?', 'Sim', 'Não', 'Solicitar documentos pendentes', 'Cadastrar no sistema', 'Preparar posto e acessos', 'Treinar na função', 'Colaborador pronto para iniciar'];
  for (const [svg] of svgs) {
    const textos = [...svg.matchAll(/<text[^>]*>([\s\S]*?)<\/text>/g)].map((m) => m[1].replace(/<\/tspan><tspan[^>]*>/g, ' ').replace(/<[^>]+>/g, '').trim());
    for (const e of esperados) assert.ok(textos.includes(e.normalize('NFC')) || textos.includes(e), `rótulo ausente: ${e}`);
  }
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

// ---------- Missão 09: seção "O custo de operar sem processos definidos" e rodapé com faixa ----------
const secaoImpacto = (html) => {
  const m = html.match(/<section id="impacto"[\s\S]*?<\/section>/);
  assert.ok(m, 'seção impacto ausente');
  return m[0];
};
const palavras = (t) => t.trim().split(/\s+/).length;

test('impacto: seção entre problema e serviços, só os cards com exibir: true, na ordem', () => {
  const html = gerar()['index.html'];
  const i = (id) => html.indexOf(`<section id="${id}"`);
  assert.ok(i('problema') < i('impacto') && i('impacto') < i('servicos'), 'ordem problema > impacto > serviços');
  const t = textosBase().impacto;
  assert.equal(t.cards.length, 7, 'os sete cards ficam nos dados, com os índices originais');
  const exibidos = t.cards.filter((c) => c.exibir === true);
  assert.deepEqual(exibidos.map((c) => c.rotulo), ['Custos invisíveis', 'Padronização das atividades', 'Conhecimento da empresa', 'Integração entre setores']);
  assert.deepEqual(t.cards.map((c) => c.exibir), [false, true, true, true, true, false, false]);
  const secao = secaoImpacto(html);
  assert.equal((secao.match(/<li class="citacao">/g) || []).length, 4);
  assert.match(secao, /<h2 id="impacto-titulo">O custo de operar sem processos definidos<\/h2>/);
  assert.ok(secao.includes(escaparTexto(t.fecho)), 'fecho como texto final');
  assert.doesNotMatch(secao, /wa\.me|botao--primario/, 'sem botão nesta seção');
  // Gerador: card oculto não aparece mesmo se mudar a ordem.
  const so1 = gerar(() => {}, (tx) => { tx.impacto.cards.forEach((c, k) => { c.exibir = k === 3; }); })['index.html'];
  assert.equal((secaoImpacto(so1).match(/<li class="citacao">/g) || []).length, 1);
});

const escaparTexto = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

test('impacto: cada card com blockquote cite https, link externo seguro, atribuição e trecho idêntico', () => {
  const secao = secaoImpacto(gerar()['index.html']);
  const cards = [...secao.matchAll(/<li class="citacao">([\s\S]*?)<\/li>/g)].map((m) => m[1]);
  const dados = textosBase().impacto.cards.filter((c) => c.exibir);
  assert.equal(cards.length, dados.length);
  cards.forEach((html, k) => {
    const c = dados[k];
    assert.match(c.url, /^https:\/\//);
    assert.ok(html.includes(`<blockquote class="citacao__trecho" cite="${escaparTexto(c.url)}">`), `cite do card ${c.rotulo}`);
    assert.ok(html.includes(`<p>${escaparTexto(c.trecho)}</p>`), `trecho idêntico: ${c.rotulo}`);
    const link = html.match(/<a [^>]*href="(https:[^"]+)"[^>]*>([\s\S]*?)<\/a>/);
    assert.ok(link, 'link externo');
    assert.equal(link[1], escaparTexto(c.url));
    assert.match(link[0], /target="_blank"/);
    assert.match(link[0], /rel="noopener noreferrer"/);
    assert.match(link[2], /abre em nova aba/, 'indicação acessível de nova aba');
    const fonte = html.match(/<p class="citacao__fonte">([\s\S]*?)<\/p>/)[1].replace(/<[^>]+>/g, '');
    assert.ok(fonte.includes(c.veiculo) && fonte.includes(c.data), `atribuição com veículo e data: ${fonte}`);
    if (c.autor) assert.ok(fonte.startsWith(c.autor), 'autor primeiro');
    assert.ok(html.includes(escaparTexto(c.explicacao)), 'texto da Alinha');
    assert.match(html, /Como atuo nesse ponto/);
  });
  assert.ok(cards[0].includes('https://abes.org.br/o-custo-invisivel-da-falta-de-processos-quanto-sua-empresa-perde-sem-perceber/'), 'link canônico da ABES');
});

test('impacto: nenhum trecho passa de 20 palavras (e o gerador recusa trecho longo)', () => {
  for (const c of textosBase().impacto.cards) assert.ok(palavras(c.trecho) <= 20, `trecho longo: ${c.trecho}`);
  assert.throws(() => gerar(() => {}, (t) => { t.impacto.cards[1].trecho = Array(21).fill('palavra').join(' '); }), /20 palavras/);
  assert.throws(() => gerar(() => {}, (t) => { t.impacto.cards[1].url = 'http://exemplo.com'; }), /https/);
});

test('impacto: nenhuma imagem, logotipo ou recurso de veículo na seção', () => {
  const secao = secaoImpacto(gerar()['index.html']);
  assert.doesNotMatch(secao, /<img|<svg[^>]*<image|background-image|logo/i);
  for (const [, url] of secao.matchAll(/\s(?:src|srcset)="([^"]+)"/g)) assert.fail(`recurso na seção: ${url}`);
  // Só links de leitura levam para fora; nenhum outro recurso externo.
  const externos = [...secao.matchAll(/href="(https?:[^"]+)"/g)].map((m) => m[1]);
  assert.equal(externos.length, 4);
});

test('rodapé: sem a linha divisória e com a faixa do copyright de largura total', () => {
  const html = gerar()['index.html'];
  const rodape = html.match(/<footer[\s\S]*<\/footer>/)[0];
  assert.match(rodape, /<div class="rodape__faixa">\s*<div class="envoltorio">\s*<p class="rodape__direitos">© 2026 <span translate="no">Alinha Processos e Sistemas<\/span><\/p>/);
  const css = readFileSync(join(RAIZ, 'css/estilo.css'), 'utf8');
  const direitos = css.match(/\.rodape__direitos \{[^}]*\}/)[0];
  assert.doesNotMatch(direitos, /border/, 'sem linha divisória acima do copyright');
  assert.match(css, /\.rodape__faixa \{[^}]*background/);
});
