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
  // Tempo total da passagem: atrasos e durações somados ficam abaixo de 5 s (WCAG 2.2.2, sem botão de pausa).
  const ms = [...js.matchAll(/depois\((\d+)|mover\([^,]+,[^,]+, (\d+)/g)].map((m) => Number(m[1] || m[2]));
  const total = ms.reduce((a, b) => a + b, 0);
  assert.ok(ms.length >= 4 && total < 5000, `passagem de ${total} ms`);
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
  assert.match(rodape, /<a class="rodape__whatsapp" href="https:\/\/wa\.me\/5581991239087\?text=[^"]+" data-origem="rodape" aria-label="WhatsApp: \(81\) 99123-9087"><img class="rodape__whatsapp-icone" src="\/img\/whatsapp\.svg" alt="" width="20" height="20"[^>]*><span>WhatsApp<\/span> <strong>\(81\) 99123-9087<\/strong><\/a>/);
  assert.match(rodape, /<a class="rodape__privacidade" href="\/privacidade">Aviso de privacidade<\/a>/);
  const svg = ler('img/whatsapp.svg');
  assert.match(svg, /viewBox="0 0 720 720"/);
  assert.equal((svg.match(/<path /g) || []).length, 2, 'glifo oficial: dois caminhos, sem redesenho');
  assert.doesNotMatch(svg, /<script|onload|xlink:href|<image/i);
  assert.doesNotMatch(css(), /rodape__slogan[^}]*font-style/, 'sem itálico no slogan');
  assert.match(css(), /\.rodape__marca \.rodape__slogan \{[^}]*color: var\(--cor-sol\)[^}]*font-weight: 700/);
});

test('fundos BPMN só textura: fluxo denso e aberto, sem moldura, com furos atrás de texto, ilustração, botões e logos', () => {
  const c = css();
  // Topo: três furos (ilustração, botão de pausa, coluna de texto); pilares, rodapé e páginas de texto também têm furos.
  for (const sel of ['.topo__desenho', '.rodape', '.texto-legal', '.secao--escura']) assert.match(c, new RegExp(`${sel.replace('.', '\.')} \{[^}]*--furo-1:`), `${sel}: furo em degradê`);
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


test('método sem losangos; metodologia BPMN só em texto (sem desenhos, nota nem botão de repetição); fechamento sem o número repetido', () => {
  const h = html();
  assert.doesNotMatch(h, /fase__marca/);
  assert.doesNotMatch(css(), /fase__marca/);
  assert.doesNotMatch(h, /exemplo__nota|exemplo__repetir|exemplo__painel|class="fluxo |class="quadro|Rever as entregas|admissão de um colaborador/);
  assert.doesNotMatch(css(), /exemplo__repetir|exemplo--armado|\.f-tarefa|\.quadro/);
  assert.ok(!existsSync(join(RAIZ, 'js/exemplo.js')), 'js/exemplo.js removido');
  const fechamento = h.match(/<section id="contato"[\s\S]*?<\/section>/)[0];
  assert.doesNotMatch(fechamento, /final__numero|99123-9087/);
  assert.match(h, /99123-9087/);
});
