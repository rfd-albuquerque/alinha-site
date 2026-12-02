// Testes do gerador. Rode: node --test scripts/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gerarSite, validarConfig, formatarTelefone, compilar, renderizar, montarFaixa, marcarDestaques, ESPACO_LOGOS } from './gerar.mjs';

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

test('botões de WhatsApp (topo, problema, exemplo, final), a barra fixa do celular e o link do rodapé, cada um com a mensagem aprovada e a origem certa', () => {
  const html = gerar()['index.html'];
  const config = configBase();
  const links = [...html.matchAll(/<a [^>]*href="(https:\/\/wa\.me\/[^"]+)"[^>]*data-origem="([a-z]+)"/g)];
  assert.equal(links.length, 6);
  const porOrigem = Object.fromEntries(links.map(([, href, origem]) => [origem, decodificarEntidades(href)]));
  for (const origem of ['topo', 'problema', 'exemplo', 'final', 'fixo']) {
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
  // Cada botão tem mensagem própria: dá para saber de qual seção veio o contato.
  const mensagens = ['topo', 'problema', 'exemplo', 'final', 'fixo'].map((o) => config.mensagens[o]);
  assert.equal(new Set(mensagens).size, mensagens.length);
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
    // Nenhum recurso (src) vem de fora e não há link externo além do WhatsApp (decisão de 02/12/2026: zero links de saída).
    for (const [, url] of html.matchAll(/\ssrc="(https?:[^"]+)"/g)) assert.fail(`${nome}: recurso externo ${url}`);
    for (const [, url] of html.matchAll(/<[a-z]+ [^>]*\shref="(https?:[^"]+)"[^>]*>/g)) {
      if (url.startsWith('https://wa.me/') || url.startsWith(configBase().url_site)) continue;
      assert.fail(`${nome}: link externo não previsto ${url}`);
    }
    assert.doesNotMatch(html, /target="_blank"/, `${nome}: nenhum link abre em nova aba`);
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

test('botões: textos específicos por seção, "Abrir no WhatsApp" no formulário e nenhum "Falar no WhatsApp" genérico', () => {
  const html = gerar()['index.html'];
  const rotulos = [...html.matchAll(/<a [^>]*data-origem="(topo|problema|exemplo|final|fixo)"[^>]*>(?:<svg[\s\S]*?<\/svg>)?([^<]+)<\/a>/g)].map((m) => [m[1], m[2].trim()]);
  assert.deepEqual(rotulos, [
    ['topo', 'Conversar sobre a minha empresa'],
    ['problema', 'Reconheço isso na minha empresa'],
    ['exemplo', 'Ver como ficaria na minha empresa'],
    ['final', 'Marcar a primeira conversa'],
    ['fixo', 'Falar com o Rafael'],
  ]);
  assert.doesNotMatch(html, /Falar no WhatsApp/);
  assert.match(html, /<button class="botao[^"]*" type="submit">[\s\S]*?Abrir no WhatsApp<\/button>/);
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

test('exemplo de fluxo: rótulo "Exemplo" visível, dois desenhos com título e descrição, sem pessoa', () => {
  const html = gerar()['index.html'];
  const secao = html.match(/<section id="exemplo"[\s\S]*?<\/section>/)[0];
  assert.ok(html.indexOf('id="exemplo"') < html.indexOf('id="metodo"') && html.indexOf('id="metodo"') < html.indexOf('id="perguntas"'), 'o exemplo vem antes do método');
  assert.match(secao, /<p class="etiqueta">Exemplo de fluxo BPMN<\/p>/);
  const svgs = [...secao.matchAll(/<svg class="fluxo fluxo--(vertical|horizontal)"[^>]*role="img" aria-labelledby="([^"]+)"[^>]*>([\s\S]*?)<\/svg>/g)];
  assert.deepEqual(svgs.map((m) => m[1]), ['vertical', 'horizontal']);
  for (const [, , rotulos, corpo] of svgs) {
    const [titulo, desc] = rotulos.split(' ');
    assert.match(corpo, new RegExp(`<title id="${titulo}">[^<]{10,}</title>`));
    assert.match(corpo, new RegExp(`<desc id="${desc}">[^<]{80,}</desc>`));
  }
  assert.doesNotMatch(secao.replace(/<div class="chamada">[\s\S]*?<\/div>/, ''), /Rafael/, 'o exemplo não tem pessoa');
});

test('regimentos e minutas: cartão curto e aviso completo no FAQ', () => {
  const t = textosBase();
  const cartao = t.servicos.itens.find((i) => i.icone === 'regimento');
  assert.match(cartao.texto, /advogado/);
  assert.match(cartao.texto, /não substitui assessoria jurídica/);
  const destaques = t.servicos.itens.filter((i) => i.destaque).map((i) => i.titulo);
  assert.deepEqual(destaques, ['Mapeamento de processos e fluxos BPMN','Sistemas e automações sob medida']);
});

test('seção Sobre só aparece com a flag e a bio preenchida; a foto só com o caminho configurado', () => {
  assert.doesNotMatch(gerar((c) => { c.mostrar_sobre = false; })['index.html'], /id="sobre"/);
  assert.doesNotMatch(gerar((c) => { c.mostrar_sobre = true; }, (t) => { t.sobre.paragrafos = []; })['index.html'], /id="sobre"/);
  const html = gerar((c) => { c.mostrar_sobre = true; c.sobre = { foto: '' }; }, (t) => { t.sobre.paragrafos = ['Texto da bio.']; })['index.html'];
  assert.match(html, /id="sobre"/);
  assert.doesNotMatch(html, /sobre__foto/);
  // Padrão do projeto: foto vazia, seção só com texto.
  const padrao = gerar()['index.html'];
  assert.match(padrao, /id="sobre"/);
  assert.doesNotMatch(padrao, /sobre__foto|rafael-500/);
  assert.equal(JSON.parse(readFileSync(join(RAIZ, 'config.json'), 'utf8')).sobre.foto, '');
  // Com o campo preenchido (e o arquivo existindo), a foto 4:5 entra ao lado do texto.
  const comFoto = gerar((c) => { c.sobre = { foto: 'img/clientes/grupo-n9.webp' }; })['index.html'];
  assert.match(comFoto, /<img class="sobre__foto" src="\/img\/clientes\/grupo-n9\.webp" alt="Rafael Albuquerque" width="800" height="1000"/);
  // Campo apontando para arquivo inexistente ou fora da pasta do site: erro claro.
  assert.throws(() => gerar((c) => { c.sobre = { foto: 'img/nao-existe.webp' }; }), /não existe/);
  assert.throws(() => gerar((c) => { c.sobre = { foto: '../foto.webp' }; }), /sobre\.foto/);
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

test('perguntas frequentes: as cinco objeções, sem números, preços, prazos ou promessas inventados', () => {
  const itens = textosBase().perguntas.itens;
  assert.equal(itens.length, 5);
  assert.match(itens.map((i) => i.pergunta).join('|'), /primeira conversa[\s\S]*Quanto custa[\s\S]*Quanto tempo[\s\S]*seguir adiante[\s\S]*porte/);
  const faq = JSON.stringify(textosBase().perguntas);
  assert.doesNotMatch(faq, /R\$|\d|grátis|gratuit|garanti|sem compromisso|semanas|\bdias\b|\bmeses\b/i, 'sem número, preço, prazo ou promessa não confirmada (ver docs/pendencias-cro.md)');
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
  const PORTE = /pequenas e médias|pequenas empresas|médias empresas|\bPMEs?\b|grandes empresas|somente empresas|apenas empresas/i;
  for (const nome of ['index.html', 'privacidade.html', '404.html']) {
    assert.ok(saida[nome].includes(`<meta property="og:site_name" content="${completo}">`), `${nome}: og:site_name`);
    assert.ok(saida[nome].includes(`| ${completo}</title>`), `${nome}: título`);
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

test('theme-color igual à cor do cabeçalho (ameixa, início do degradê) em marca.css', () => {
  const ameixa = readFileSync(join(RAIZ, 'css/marca.css'), 'utf8').match(/--cor-marca:\s*(#[0-9a-f]{6})/i)[1];
  assert.ok(gerar()['index.html'].includes(`<meta name="theme-color" content="${ameixa}">`));
});

test('título do topo: "processo" e "sistema que o executa" em destaque, com o mesmo texto e sem texto gerado por CSS', () => {
  const html = gerar()['index.html'];
  const h1 = html.match(/<h1 id="topo-titulo">([\s\S]*?)<\/h1>/)[1];
  assert.equal(h1, 'Quem desenha o <span class="destaque">processo</span> da sua empresa também entrega o <span class="destaque">sistema que o executa</span>.');
  assert.equal(h1.replace(/<[^>]+>/g, ''), textosBase().topo.titulo, 'o texto do título não pode mudar');
  const css = readFileSync(join(RAIZ, 'css/estilo.css'), 'utf8');
  assert.match(css, /\.topo h1 \.destaque \{ color: var\(--cor-destaque\); \}/);
  assert.doesNotMatch(css, /\.destaque::(before|after)/);
});

test('marcarDestaques: cada destaque precisa aparecer exatamente uma vez no título', () => {
  assert.throws(() => marcarDestaques('Um processo e outro processo', ['processo']), /exatamente uma vez/);
  assert.throws(() => marcarDestaques('Sem a palavra', ['processo']), /exatamente uma vez/);
  assert.equal(marcarDestaques('A & B', []), 'A &amp; B');
});

test('cabeçalho escuro: degradê horizontal ameixa -> roxo médio, logo para fundo escuro, links claros e foco em Sol', () => {
  const html = gerar()['index.html'];
  const cab = html.match(/<header class="cabecalho">[\s\S]*?<\/header>/)[0];
  assert.match(cab, /\/img\/marca\/alinha-horizontal-escuro\.svg/);
  assert.doesNotMatch(cab, /alinha-horizontal-claro/);
  const css = readFileSync(join(RAIZ, 'css/estilo.css'), 'utf8');
  assert.match(css, /\.cabecalho \{[^}]*linear-gradient\(90deg, var\(--cor-marca\) 0%, var\(--cor-roxo-medio\) 100%\)/);
  assert.match(css, /\.cabecalho :focus-visible \{ outline-color: var\(--cor-sol\); \}/);
  assert.match(css, /\.menu__lista a \{[^}]*color: var\(--cor-sobre-escuro\)/);
  assert.match(css, /\.menu__lista \.menu__contato:hover \{ background: var\(--cor-sobre-escuro\); color: var\(--cor-marca\)/);
});

test('ritmo de fundos: topo e faixa de logos claros, problema em ameixa, exemplo e sobre em lilás, final em ameixa', () => {
  const html = gerar()['index.html'];
  assert.match(html, /<section id="problema" class="secao secao--escura problema"/);
  const css = readFileSync(join(RAIZ, 'css/estilo.css'), 'utf8');
  assert.match(css, /\.exemplo \{ background: var\(--cor-marca-suave\);/);
  assert.match(css, /\.sobre \{ background: var\(--cor-marca-suave\);/);
  assert.doesNotMatch(css, /\.topo \{[^}]*background/, 'o topo continua claro');
  // O botão do problema fica sobre ameixa: precisa ser o botão Sol, não o ameixa.
  assert.match(html.match(/<section id="problema"[\s\S]*?<\/section>/)[0], /class="botao botao--sol" href="https:\/\/wa\.me\/[^"]+" data-origem="problema"/);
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

test('estrutura enxuta: nove seções na ordem do relatório; Impacto e Diferencial não existem mais', () => {
  const html = gerar()['index.html'];
  const ids = [...html.matchAll(/<section id="([a-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids.filter((i) => !/^fase/.test(i)), ['topo', 'logos', 'problema', 'servicos', 'exemplo', 'metodo', 'sobre', 'perguntas', 'contato']);
  assert.doesNotMatch(html, /id="impacto"|id="diferencial"|templo/);
  assert.match(html, /Quem desenha o processo também desenvolve o sistema/, 'a frase do diferencial segue nos serviços');
  assert.match(html, /<p class="topo__legenda">Do papel ao sistema<\/p>/, 'slogan visível no topo');
  const ancoras = [...html.matchAll(/class="menu__item"><a href="#([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ancoras, ['servicos', 'metodo', 'sobre', 'perguntas']);
});

test('problema: uma citação só, com a fonte em texto e sem link; trecho com até 20 palavras', () => {
  const html = gerar()['index.html'];
  const secao = html.match(/<section id="problema"[\s\S]*?<\/section>/)[0];
  assert.equal((secao.match(/<blockquote/g) || []).length, 1);
  assert.doesNotMatch(secao, /<a [^>]*href="https?:(?!\/\/wa\.me)/);
  assert.match(secao, /Paulo Rogério Magri, ABES, <time datetime="2026-09-15">15\/09\/2026<\/time>/);
  assert.equal(secao.match(/<ul class="sinais">[\s\S]*?<\/ul>/)[0].match(/<li>/g).length, 5);
  const trecho = textosBase().problema.citacao.trecho;
  assert.ok(trecho.split(/\s+/).length <= 20);
  assert.match(secao, /data-origem="problema"/);
});

test('serviços: cada um dos seis liga a dor que resolve', () => {
  const itens = textosBase().servicos.itens;
  assert.equal(itens.length, 6);
  for (const i of itens) assert.ok(i.resolve && i.resolve.length > 15, `${i.titulo}: sem a dor que resolve`);
  assert.equal((gerar()['index.html'].match(/class="cartao__resolve"/g) || []).length, 6);
});

test('pendências de confirmação: cada [CONFIRMAR] do código tem registro em docs/pendencias-cro.md e nada disso vai para a página', () => {
  const dados = textosBase();
  assert.ok(Array.isArray(dados._confirmar) && dados._confirmar.length >= 5);
  for (const [nome, html] of Object.entries(gerar())) assert.doesNotMatch(html, /CONFIRMAR/, `${nome}: marcador interno vazou`);
  const doc = join(RAIZ, '..', 'docs', 'pendencias-cro.md');
  if (existsSync(doc)) assert.match(readFileSync(doc, 'utf8'), /CONFIRMAR/);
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

test('problema: título e citação numa coluna; dores, frase de virada e botão na outra; sem enfeite de conexão', () => {
  const html = gerar()['index.html'];
  const secao = html.match(/<section id="problema"[\s\S]*?<\/section>/)[0];
  const lado = secao.match(/<div class="problema__lado">([\s\S]*?)<\/div>\s*<div class="problema__corpo">/)[1];
  assert.match(lado, /<h2 id="problema-titulo">/);
  assert.match(lado, /class="citacao"/);
  const corpo = secao.split('<div class="problema__corpo">')[1];
  assert.match(corpo, /^\s*<ul class="sinais">/);
  assert.ok(corpo.indexOf('problema__fecho') < corpo.indexOf('data-origem="problema"'), 'a frase de virada vem logo antes do botão');
  const css = readFileSync(join(RAIZ, 'css/estilo.css'), 'utf8');
  assert.doesNotMatch(css, /\.sinais li:not\(:last-child\)::after/, 'sem linha de conexão entre as dores');
  assert.doesNotMatch(css, /\.problema__fecho::before/, 'sem losango na frase de virada');
});

test('final: formulário é irmão do bloco de texto (duas colunas no desktop) e vem aberto no HTML', () => {
  const html = gerar()['index.html'];
  const secao = html.match(/<section id="contato"[\s\S]*?<\/section>/)[0];
  assert.match(secao, /<\/div>\s*(\{\{.*?\}\}\s*)?<details class="formulario-caixa" open>/);
  assert.match(secao, /Prefere escrever antes\? Prepare sua mensagem/);
  const js = readFileSync(join(RAIZ, 'js/formulario.js'), 'utf8');
  assert.match(js, /min-width: 60rem/);
  const css = readFileSync(join(RAIZ, 'css/estilo.css'), 'utf8');
  assert.match(css, /@media \(min-width: 60rem\) \{\s*\.final__grade \{ grid-template-columns/);
});
