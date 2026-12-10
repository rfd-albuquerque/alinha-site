// Testes das animações: topo em ciclo e linha do método (missão 06) e painel do projeto (revisão 11, no lugar do exemplo de fluxo).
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
const JS = ['js/desenho-topo.js', 'js/linha-tempo.js', 'js/painel.js'];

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

test('topo: sequência única com botão de controle, pausa por tela, aba e teclado, estado final no HTML', () => {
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
  assert.match(js, /\.animate\(/, 'Web Animations API');
  assert.doesNotMatch(js, /iterations|Infinity|requestAnimationFrame|setInterval/, 'sem laço nem relógio próprio');
  // O HTML traz o estado final: folha, fluxo de cinco etapas, seta, tela e os quatro cartões.
  for (const cls of ['d-folha', 'd-camera', 'est-1', 'est-5', 'est-6', 'd-ficha', 'd-tela-grupo', 'k-t', 'k-f', 'k-d', 'k-c', 'd-check-grupo']) assert.match(h, new RegExp(`class="[^"]*\\b${cls}\\b`), cls);
  const c = css();
  // Nenhum estado inicial escondido no CSS: tudo que some no começo é posto pelas animações do JS.
  assert.doesNotMatch(c, /\.est[-\w]*[^{]*\{[^}]*opacity:\s*0/);
  assert.doesNotMatch(c, /@keyframes ciclo-|--ciclo|desenho--vivo|desenho--pausado/);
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

test('painel do projeto: estado final no HTML, uma passagem curta ao entrar na tela, menos movimento vai direto ao fim', () => {
  const h = html();
  const metodo = h.match(/<section id="metodo"[\s\S]*?<div class="linha-tempo">/)[0];
  // O monitor fica dentro da introdução: depois do parágrafo e antes das quatro fases.
  assert.ok(metodo.indexOf('painel exclusivo') < metodo.indexOf('class="monitor"'));
  const fig = metodo.match(/<figure class="monitor" data-painel>[\s\S]*?<\/figure>/)[0];
  assert.match(fig, /role="img" aria-label="Quadro de acompanhamento do projeto\. Os cartões mostram as entregas a fazer, em andamento e concluídas\."/);
  assert.match(fig, /Painel do projeto/);
  // Estado final (sem JavaScript e com menos movimento): A fazer = Treinamento; Em andamento = Desenho; Concluído = Mapeamento.
  const colunas = [...fig.matchAll(/<div class="kanban__coluna[^"]*" data-coluna="(\d)"><p class="kanban__titulo">([^<]+)<\/p><ul class="kanban__lista">([\s\S]*?)<\/ul><\/div>/g)];
  assert.deepEqual(colunas.map((c) => c[2]), ['A fazer', 'Em andamento', 'Concluído']);
  const nomes = colunas.map((c) => [...c[3].matchAll(/<span class="kanban__nome">([^<]+)<\/span>/g)].map((m) => m[1]));
  assert.deepEqual(nomes, [['Treinamento da equipe'], ['Desenho do novo fluxo'], ['Mapeamento do processo']]);
  assert.match(colunas[2][3], /kanban__cartao--feito/);
  const js = ler('js/painel.js');
  assert.match(js, /IntersectionObserver/);
  assert.match(js, /prefers-reduced-motion/);
  assert.match(js, /\.animate\(/, 'FLIP com Web Animations');
  assert.match(js, /estadoFinal\(\)/);
  // Laço calmo: a passagem (cursor e cartões) dura menos de 5 s, depois há repouso longo e o botão de pausa (WCAG 2.2.2).
  const repouso = Number(js.match(/var REPOUSO = (\d+)/)[1]);
  assert.ok(repouso >= 4000, `repouso de ${repouso} ms`);
  assert.match(js, /desenho__pausa/);
  assert.match(js, /function interromper/);
  const ms = [...js.matchAll(/levar\([^,]+,[^,]+, (\d+)|depois\((\d+),/g)].map((m) => Number(m[1] || m[2])).filter((n) => n < 1000);
  const passagem = ms.reduce((a, b) => a + b, 0);
  assert.ok(ms.length >= 3 && passagem + 2 * 770 < 5000, `passagem de ${passagem} ms`);
  // Nada fica oculto sem JavaScript; a altura das listas é reservada (dois cartões).
  const c = css();
  assert.doesNotMatch(c, /\.monitor--armado[^{]*\{[^}]*(opacity:\s*0|visibility:\s*hidden)/);
  assert.match(c, /\.kanban__lista \{[^}]*min-height: calc\(2 \* var\(--cartao-alt\)/);
  assert.match(c, /\.kanban__cartao--feito \.kanban__check \{ opacity: 1;/);
});

test('controles de pausa: discretos (13 px, peso normal, cinza), alvo de 44 px (v2) e contorno de foco', () => {
  const c = css();
  for (const sel of ['.desenho__pausa', '.logos__pausa']) {
    const regra = c.match(new RegExp(`${sel.replace('.', '\.')}[^{]*\{([^}]*)\}`));
    assert.ok(regra, sel);
    assert.match(regra[1], /font-size:\s*0\.8125rem/, `${sel}: 13 px`);
    assert.match(regra[1], /font-weight:\s*400/, `${sel}: peso normal`);
    assert.match(regra[1], /min-height:\s*2\.75rem/, `${sel}: alvo de 44 px (v2; o mínimo do WCAG 2.5.8 é 24 px)`);
    assert.doesNotMatch(regra[1], /var\(--cor-marca\)/, `${sel}: sem cor de ação`);
  }
  assert.match(c, /:focus-visible \{ outline: 3px solid var\(--cor-foco\)/);
});

test('topo sem linha de apoio e sem legenda visível no desenho; rodapé com slogan em destaque, link do WhatsApp com glifo oficial e botão de privacidade', () => {
  const h = html();
  assert.doesNotMatch(h, /Consultoria conduzida em conjunto/);
  // 02/12/2026: a linha "Atendimento direto com o Rafael, pelo WhatsApp." saiu do topo (pendência 9 do CRO resolvida pela remoção).
  const topoHtml = h.match(/<section id="topo"[\s\S]*?<\/section>/)[0];
  assert.doesNotMatch(topoHtml, /class="apoio"/);
  assert.doesNotMatch(h, /Atendimento direto com o Rafael/);
  // Revisão 11: sem legenda visível na animação de abertura; a assinatura "Do papel ao sistema" fica no rodapé.
  assert.doesNotMatch(topoHtml, /topo__legenda|>Do papel ao sistema</);
  assert.doesNotMatch(css(), /topo__legenda/);
  const rodape = h.match(/<footer[\s\S]*<\/footer>/)[0];
  assert.match(rodape, /<p class="rodape__slogan">Do papel ao sistema<\/p>/);
  assert.match(rodape, /<a class="rodape__whatsapp" href="https:\/\/wa\.me\/5581991239087\?text=[^"]+" data-origem="rodape" aria-label="WhatsApp: \(81\) 99123-9087"><img class="rodape__whatsapp-icone" src="\/img\/whatsapp\.svg" alt="" width="20" height="20"[^>]*><strong>\(81\) 99123-9087<\/strong><\/a>/);
  assert.match(rodape, /<a class="rodape__privacidade" href="\/privacidade">Aviso de privacidade<\/a>/);
  const svg = ler('img/whatsapp.svg');
  assert.match(svg, /viewBox="0 0 720 720"/);
  assert.equal((svg.match(/<path /g) || []).length, 2, 'glifo oficial: dois caminhos, sem redesenho');
  assert.doesNotMatch(svg, /<script|onload|xlink:href|<image/i);
  assert.doesNotMatch(css(), /rodape__slogan[^}]*font-style/, 'sem itálico no slogan');
  assert.match(css(), /\.rodape__marca \.rodape__slogan \{[^}]*color: var\(--cor-sobre-escuro-suave\)[^}]*font-weight: 500/);
});

test('sem fundos decorativos: nenhuma máscara, furo nem arquivo de fundo BPMN (10/12/2026, visual premium)', () => {
  const c = css();
  assert.doesNotMatch(c, /mask-composite|--furo-|--fluxo-|--bpmn-|fundo-fluxo/);
  assert.doesNotMatch(c, /#[0-9a-fA-F]{3,8}\b/, 'cor fora de marca.css');
  assert.equal(existsSync(join(RAIZ, 'img/marca/fundo-fluxo.svg')), false);
  assert.equal(existsSync(join(RAIZ, 'scripts/gerar-fundos.mjs')), false);
});

test('método sem losangos; metodologia BPMN com desenho decorativo, sem nota nem botão de repetição; fechamento sem o número repetido', () => {
  const h = html();
  assert.doesNotMatch(h, /fase__marca/);
  assert.doesNotMatch(css(), /fase__marca/);
  assert.doesNotMatch(h, /exemplo__nota|exemplo__repetir|exemplo__painel|class="quadro|Rever as entregas|admissão de um colaborador/);
  assert.doesNotMatch(css(), /exemplo__repetir|exemplo--armado|\.quadro/);
  assert.ok(!existsSync(join(RAIZ, 'js/exemplo.js')), 'js/exemplo.js removido');
  const fechamento = h.match(/<section id="contato"[\s\S]*?<\/section>/)[0];
  assert.doesNotMatch(fechamento, /final__numero|99123-9087/);
  assert.match(h, /99123-9087/);
});

test('fluxo com raias: desenho decorativo em laço calmo, com botão de pausa, pausa fora da tela e estado final no HTML', () => {
  const js = ler('js/fluxo.js');
  assert.match(js, /IntersectionObserver/);
  assert.match(js, /visibilitychange/);
  assert.match(js, /prefers-reduced-motion/);
  assert.match(js, /\.animate\(/);
  assert.match(js, /REPOUSO = (4|5|6)\d{3}/, 'repouso de alguns segundos antes de recomeçar');
  assert.doesNotMatch(js, /Infinity|requestAnimationFrame|setInterval/);
  const h = html();
  const fig = h.match(/<figure class="fluxo" data-fluxo>[\s\S]*?<\/figure>/)[0];
  assert.match(fig, /<button[^>]*class="desenho__pausa"[^>]*\shidden/);
  for (const cls of ['f-quadro', 'f-raia', 'f-passo--1', 'f-passo--8', 'f-ficha', 'f-decisao']) assert.match(fig, new RegExp(`class="[^"]*\\b${cls}\\b`), cls);
});
