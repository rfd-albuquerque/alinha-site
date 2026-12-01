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

test('controles novos: alvo de toque de 44 px e foco visível herdado', () => {
  const c = css();
  for (const sel of ['.desenho__pausa', '.exemplo__repetir']) {
    const regra = c.match(new RegExp(`${sel.replace('.', '\\.')}[^{]*\\{[^}]*min-height:\\s*2\\.75rem`));
    assert.ok(regra, `${sel}: min-height 2.75rem (44 px)`);
  }
});
