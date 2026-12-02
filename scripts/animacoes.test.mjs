// Testes das três animações da missão 06 (topo em ciclo, linha do método, exemplo de fluxo).
// Rode: node --test scripts/animacoes.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const ler = (rel) => readFileSync(join(RAIZ, rel), 'utf8');
const html = () => ler('index.html');
const css = () => ler('css/estilo.css');
const JS = ['js/desenho-topo.js', 'js/linha-tempo.js', 'js/exemplo.js'];

// Corpo de um bloco @media (...) { ... } do CSS, achando a chave de fechamento certa.
function blocoMedia(texto, consulta) {
  const i = texto.indexOf(consulta);
  assert.ok(i >= 0, `sem ${consulta}`);
  let nivel = 0;
  for (let j = texto.indexOf('{', i); j < texto.length; j++) {
    if (texto[j] === '{') nivel++;
    if (texto[j] === '}' && --nivel === 0) return texto.slice(texto.indexOf('{', i) + 1, j);
  }
  throw new Error('bloco não fechado');
}

test('os três js existem, têm sintaxe válida e entram na página com versão', () => {
  for (const arq of JS) {
    assert.ok(existsSync(join(RAIZ, arq)), `${arq} não existe`);
    execFileSync(process.execPath, ['--check', join(RAIZ, arq)]);
    assert.match(html(), new RegExp(`<script src="/${arq.replace('.', '\\.')}\\?v=[0-9a-f]{8}" defer></script>`), `${arq} fora da página`);
  }
});

test('nenhum js novo usa listener de rolagem, innerHTML nem estilo inline por atributo', () => {
  for (const arq of JS) {
    const js = ler(arq);
    assert.doesNotMatch(js, /addEventListener\(\s*['"](scroll|wheel|touchmove)['"]/, `${arq}: listener de rolagem`);
    assert.doesNotMatch(js, /\bonscroll\b|\.innerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function/, `${arq}: API insegura ou de rolagem`);
    assert.doesNotMatch(js, /setAttribute\(\s*['"]style['"]/, `${arq}: estilo por atributo`);
    assert.match(js, /prefers-reduced-motion/, `${arq}: não consulta movimento reduzido`);
  }
});

test('topo em ciclo: botão de controle, pausa por tela, aba e teclado, estado final sem JavaScript', () => {
  const h = html();
  const botao = h.match(/<button[^>]*class="desenho__pausa"[^>]*>[^<]*<\/button>/)[0];
  assert.match(botao, /type="button"/);
  assert.match(botao, /\shidden/);
  assert.match(botao, /data-pausar="Pausar animação"/);
  assert.match(botao, /data-continuar="Retomar animação"/);
  assert.match(botao, />Pausar animação</);
  const js = ler('js/desenho-topo.js');
  assert.match(js, /IntersectionObserver/);
  assert.match(js, /visibilitychange/);
  assert.match(js, /document\.hidden/);
  const c = css();
  const movimento = blocoMedia(c, '@media (prefers-reduced-motion: no-preference)');
  // O ciclo só existe com a classe posta pelo JS e fora do modo de menos movimento.
  assert.match(c, /\.desenho--vivo/);
  assert.match(c, /@keyframes ciclo-/);
  assert.match(c, /animation-play-state:\s*paused/);
  assert.match(c, /--ciclo:\s*12s/);
  assert.doesNotMatch(movimento, /^\s*\.est-1 \{/m);
  // Sem a classe, o desenho aparece no estado final: nada oculto por padrão.
  const semVivo = c.replace(/\.desenho--vivo[^{]*\{[^}]*\}/g, '');
  assert.doesNotMatch(semVivo, /\.est-\d[^{]*\{[^}]*opacity:\s*0/);
  assert.match(h, /<title id="desenho-topo-titulo">Do papel ao sistema: anotações de trabalho se transformam em um fluxo organizado e, em seguida, na interface de um sistema\.<\/title>/);
});

test('linha do método: progresso por rolagem em CSS com reserva por IntersectionObserver e estado completo sem JS', () => {
  const h = html();
  assert.equal((h.match(/<span class="fase__progresso" aria-hidden="true"><\/span>/g) || []).length, 4);
  const c = css();
  assert.match(c, /@supports \(animation-timeline: view\(\)\)/);
  assert.match(c, /view-timeline/);
  assert.match(c, /animation-range/);
  assert.match(c, /\.linha-tempo--viva/);
  const js = ler('js/linha-tempo.js');
  assert.match(js, /IntersectionObserver/);
  assert.match(js, /CSS\.supports\(\s*['"]animation-timeline: view\(\)['"]\s*\)/);
  assert.match(js, /linha-tempo--viva/);
  // Os textos nunca ficam ocultos: nenhuma regra da linha viva mexe em opacity ou visibility das etapas.
  const vivo = c.split('\n').filter((l) => /linha-tempo--viva/.test(l)).join('\n');
  assert.doesNotMatch(vivo, /etapa__corpo|\.etapa p|opacity:\s*0|visibility:\s*hidden|display:\s*none/);
});

test('exemplo animado: linhas com pathLength, doze passos nos dois desenhos, sem marker, botão Ver de novo', () => {
  const h = html();
  const svgs = [...h.matchAll(/<svg class="fluxo fluxo--(?:vertical|horizontal)"[\s\S]*?<\/svg>/g)].map((m) => m[0]);
  assert.equal(svgs.length, 2);
  for (const svg of svgs) {
    assert.doesNotMatch(svg, /<marker|marker-end/, 'seta por marker aparece antes da linha');
    const ligacoes = [...svg.matchAll(/<path class="f-ligacao[^"]*"[^>]*>/g)].map((m) => m[0]);
    assert.ok(ligacoes.length >= 8);
    for (const l of ligacoes) assert.match(l, /pathLength="1"/, 'ligação sem pathLength');
    for (let n = 1; n <= 12; n++) assert.match(svg, new RegExp(`class="[^"]*\\bx${n}\\b`), `passo x${n} ausente`);
    assert.match(svg, /<title id="exemplo-[vh]-titulo">Exemplo de fluxo de admissão de um novo colaborador<\/title>/);
    assert.match(svg, /<desc id="exemplo-[vh]-desc">[^<]{80,}<\/desc>/);
    assert.match(svg, /<rect class="f-tarefa" rx="8"/, 'cantos de atividade preservados');
    assert.match(svg, /<path class="f-decisao"/, 'losango do gateway preservado');
    assert.match(svg, /<circle class="f-evento f-evento--fim"/, 'evento final preservado');
  }
  const botao = h.match(/<button[^>]*class="exemplo__repetir"[^>]*>[^<]*<\/button>/)[0];
  assert.match(botao, /type="button"/);
  assert.match(botao, /\shidden/);
  assert.match(botao, />Ver de novo</);
  const js = ler('js/exemplo.js');
  assert.match(js, /IntersectionObserver/);
  const c = css();
  assert.match(c, /\.exemplo--armado/);
  assert.match(c, /\.exemplo--rodando/);
  assert.match(c, /stroke-dashoffset/);
  // Armar o ocultamento exige JS e movimento permitido: sem eles o diagrama fica completo.
  assert.match(js, /exemplo--armado/);
});

test('controles de pausa e repetição: discretos (13 px, peso normal, cinza), alvo de 44 px (v2) e contorno de foco', () => {
  const c = css();
  for (const sel of ['.desenho__pausa', '.exemplo__repetir', '.logos__pausa']) {
    const regra = c.match(new RegExp(`${sel.replace('.', '\.')}[^{]*\{([^}]*)\}`));
    assert.ok(regra, sel);
    assert.match(regra[1], /font-size:\s*0\.8125rem/, `${sel}: 13 px`);
    assert.match(regra[1], /font-weight:\s*400/, `${sel}: peso normal`);
    assert.match(regra[1], /min-height:\s*2\.75rem/, `${sel}: alvo de 44 px (v2; o mínimo do WCAG 2.5.8 é 24 px)`);
    assert.doesNotMatch(regra[1], /var\(--cor-marca\)/, `${sel}: sem cor de ação`);
  }
  assert.match(c, /:focus-visible \{ outline: 3px solid var\(--cor-foco\)/);
  assert.match(c, /\.exemplo__painel :focus-visible \{ outline-color: var\(--cor-sol\)/);
});

test('item 0: nenhuma linha do desenho vertical cruza o rótulo das raias', () => {
  const h = html();
  const v = h.match(/<svg class="fluxo fluxo--vertical"[\s\S]*?<\/svg>/)[0];
  const nomes = [...v.matchAll(/<text class="f-raia-nome f-raia-nome--fim" x="(\d+)" y="(\d+)">([^<]+)<\/text>/g)];
  assert.deepEqual(nomes.map((m) => m[3]), ['RH', 'Gestor da área']);
  // Rótulos ancorados à direita (x = 336): ocupam no máximo 130 px à esquerda desse ponto; as linhas verticais (x = 112 e x = 263) ficam longe.
  for (const [, x, y, nome] of nomes) {
    const largura = nome.length * 8.5;
    const xi = Number(x) - largura, xf = Number(x);
    const linhas = [...v.matchAll(/d="M(\d+) (\d+)V(\d+)(?:H\d+)?"/g)].map((m) => ({ x: Number(m[1]), a: Math.min(Number(m[2]), Number(m[3])), b: Math.max(Number(m[2]), Number(m[3])) }));
    for (const l of linhas) {
      const cruza = l.x >= xi - 4 && l.x <= xf + 4 && l.a <= Number(y) + 4 && l.b >= Number(y) - 16;
      assert.ok(!cruza, `linha x=${l.x} (${l.a}-${l.b}) cruza o rótulo ${nome}`);
    }
  }
});

test('topo sem frase de apoio; rodapé com slogan em destaque, link do WhatsApp com glifo oficial e botão de privacidade', () => {
  const h = html();
  assert.doesNotMatch(h, /topo__apoio|Consultoria conduzida em conjunto/);
  assert.doesNotMatch(css(), /topo__apoio/);
  assert.ok(!('apoio' in JSON.parse(ler('src/textos.json')).topo));
  const rodape = h.match(/<footer[\s\S]*<\/footer>/)[0];
  assert.match(rodape, /<p class="rodape__slogan">Do papel ao sistema<\/p>/);
  assert.match(rodape, /<a class="rodape__whatsapp" href="https:\/\/wa\.me\/5581991239087\?text=[^"]+" data-origem="rodape" aria-label="WhatsApp: \(81\) 99123-9087"><img class="rodape__whatsapp-icone" src="\/img\/whatsapp\.svg" alt="" width="20" height="20"[^>]*><strong>\(81\) 99123-9087<\/strong><\/a>/);
  assert.match(rodape, /<a class="rodape__privacidade" href="\/privacidade">Aviso de privacidade<\/a>/);
  const svg = ler('img/whatsapp.svg');
  assert.match(svg, /viewBox="0 0 720 720"/);
  assert.equal((svg.match(/<path /g) || []).length, 2, 'glifo oficial: dois caminhos, sem redesenho');
  assert.doesNotMatch(svg, /<script|onload|xlink:href|<image/i);
  assert.doesNotMatch(css(), /rodape__slogan[^}]*font-style/, 'sem itálico no slogan');
  assert.match(css(), /\.rodape__marca \.rodape__slogan \{[^}]*color: var\(--cor-sol\)[^}]*font-weight: 700/);
});

test('pilares: texto dentro de cada pilar, sem hifenização, 14 px no mínimo e pilares empilhados quando não cabem', () => {
  const h = html();
  const miolo = h.match(/<div class="templo__miolo">[\s\S]*?<div class="templo__base"/)[0];
  const pilares = [...miolo.matchAll(/<div class="templo__pilar[^"]*">\s*<h3 class="templo__titulo">([^<]+)<\/h3>\s*<p class="templo__texto">([^<]+)<\/p>\s*<\/div>/g)];
  assert.deepEqual(pilares.map((m) => m[1]), ['Processos', 'Pessoas', 'Sistemas']);
  const c = css();
  for (const m of c.matchAll(/\.templo[^{]*\{[^}]*\}/g)) assert.doesNotMatch(m[0], /hyphens:\s*auto/, 'nenhuma hifenização automática nos pilares');
  assert.match(c, /\.templo__pilar \{[^}]*hyphens: manual/);
  for (const m of c.matchAll(/\.templo__texto \{[^}]*font-size:\s*([\d.]+)rem/g)) assert.ok(Number(m[1]) >= 0.875, `texto do pilar abaixo de 14 px (${m[1]}rem)`);
  assert.match(c, /@container \(min-width: 27\.5rem\)/);
  assert.match(c, /\.templo \{[^}]*container-type: inline-size/);
});

test('fundos BPMN só textura: fluxo denso e aberto, sem moldura, com furos atrás de texto, ilustração, botões e logos', () => {
  const c = css();
  // Topo: três furos (ilustração, botão de pausa, coluna de texto); pilares, rodapé e páginas de texto também têm furos.
  for (const sel of ['.topo__desenho', '.templo', '.rodape', '.texto-legal', '.secao--escura']) assert.match(c, new RegExp(`${sel.replace('.', '\.')} \{[^}]*--furo-1:`), `${sel}: furo em degradê`);
  assert.match(c, /\.topo__desenho \{[^}]*--furo-2:[^}]*--furo-3:/, 'topo: furo do botão e da coluna de texto');
  assert.match(c, /mask-composite: intersect, intersect, intersect/);
  assert.doesNotMatch(c, /\.topo::before|\.topo::after|fundo-bpmn|padrao-bpmn/);
  assert.doesNotMatch(c, /#[0-9a-fA-F]{3,8}\b/, 'cor fora de marca.css');
  const arquivos = ['fundo-fluxo', 'fundo-fluxo-movel', 'fundo-fluxo-esq', 'fundo-fluxo-esq-movel'];
  for (const arq of [...arquivos, ...arquivos.map((a) => a.replace(/(-movel)?$/, '-caminho$1'))]) {
    const svg = ler(`img/marca/${arq}.svg`);
    for (const [, w] of svg.matchAll(/<rect [^>]*width="(\d+)"/g)) assert.ok(Number(w) < 300, `${arq}: retângulo de ${w} parece moldura de pool`);
  }
  // Escala: o desenho largo tem 3200 de largura na mesma caixa que antes tinha 2000 (elementos a 62,5%); traço fino.
  const largo = ler('img/marca/fundo-fluxo.svg');
  assert.match(largo, /viewBox="0 0 3200 1600"/);
  assert.match(largo, /stroke-width="2\.6"/);
  assert.match(largo, /M0 260L3200 260/, 'raias cruzam de ponta a ponta');
  assert.ok((largo.match(/<rect /g) || []).length >= 60, 'processo extenso: muitas atividades');
  assert.ok((largo.match(/<circle /g) || []).length >= 30, 'muitos eventos e gateways inclusivos');
  assert.match(ler('img/marca/fundo-fluxo-movel.svg'), /viewBox="0 0 1300 2275"/);
});

test('método sem losangos, nota do exemplo nova e em itálico, fechamento sem o número repetido', () => {
  const h = html();
  assert.doesNotMatch(h, /fase__marca/);
  assert.doesNotMatch(css(), /fase__marca/);
  assert.match(h, /<figcaption class="exemplo__nota">Fluxo ilustrativo criado para demonstrar o método\. Não representa um processo real\.<\/figcaption>/);
  assert.match(css(), /\.exemplo__nota \{[^}]*font-style: italic/);
  const fechamento = h.match(/<section id="contato"[\s\S]*?<\/section>/)[0];
  assert.doesNotMatch(fechamento, /final__numero|99123-9087/);
  assert.match(h, /99123-9087/, 'o número continua no rodapé');
  assert.match(ler('../conteudo/textos-revisados-2026-12-01.md'), /Não representa um processo real\./);
});
