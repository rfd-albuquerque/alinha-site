#!/usr/bin/env node
// Confere o contraste (WCAG 2.2, nível AA) dos pares de cores usados na página, lendo css/marca.css.
// Uso: node scripts/contraste.mjs   (rode sempre que trocar as cores da marca)
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(join(RAIZ, 'css/marca.css'), 'utf8');
const cores = Object.fromEntries([...css.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]));

const canal = (x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
const luminancia = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => canal(parseInt(hex.slice(i, i + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const razao = (a, b) => {
  const [l1, l2] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
};

// [frente, fundo, uso, mínimo] — 4,5 para texto; 3 para bordas, ícones e contorno de foco.
const PARES = [
  ['cor-texto', 'cor-fundo', 'texto', 4.5],
  ['cor-texto-suave', 'cor-fundo', 'texto secundário', 4.5],
  ['cor-texto-suave', 'cor-superficie', 'texto secundário em cartões', 4.5],
  ['cor-texto-suave', 'cor-superficie-suave', 'texto secundário na chamada final', 4.5],
  ['cor-texto', 'cor-marca-suave', 'texto na faixa do meio', 4.5],
  ['cor-sobre-marca', 'cor-marca', 'texto do botão', 4.5],
  ['cor-sobre-marca', 'cor-marca-forte', 'botão com o mouse em cima', 4.5],
  ['cor-marca', 'cor-fundo', 'links e botão Contato', 4.5],
  ['cor-marca', 'cor-superficie', 'frase de fecho do problema', 4.5],
  ['cor-marca', 'cor-marca-suave', 'ícones dos serviços', 3],
  ['cor-destaque', 'cor-fundo', 'etiqueta Exemplo (texto pequeno)', 4.5],
  ['cor-marca', 'cor-sol', 'texto ameixa no teto dos pilares (Sol)', 4.5],
  ['cor-sobre-escuro', 'cor-escuro', 'texto na faixa escura', 4.5],
  ['cor-sobre-escuro-suave', 'cor-escuro', 'texto secundário na faixa escura', 4.5],
  ['cor-sobre-escuro', 'cor-escuro-2', 'título dos pilares', 4.5],
  // v2 (experiência): pares novos
  ['cor-sobre-escuro-suave', 'cor-escuro-2', 'texto dos cartões do fluxo no diferencial', 4.5],
  ['cor-sobre-escuro-suave', 'cor-escuro-fundo', 'texto do fechamento e dos cartões ameixa no ponto mais escuro', 4.5],
  ['cor-sobre-escuro', 'cor-escuro-fundo', 'título do fechamento no ponto mais escuro', 4.5],
  ['cor-marca', 'cor-marca-suave', 'frase de virada, veículo e rótulo da atuação', 4.5],
  ['cor-marca', 'cor-superficie-suave', 'tarja do veículo no impacto', 4.5],
  ['cor-texto', 'cor-marca-suave', 'explicação do cartão de impacto', 4.5],
  ['cor-texto-suave', 'cor-superficie-suave', 'palco do desenho do topo (traço secundário)', 3],
  ['cor-destaque', 'cor-fundo', 'fase 2 (Direção) no título do método', 4.5],
  ['fase-3', 'cor-fundo', 'fase 3 (Desenho) no título do método', 4.5],
  ['fase-4', 'cor-fundo', 'fase 4 (Implantação) no título do método', 4.5],
  ['cor-marca', 'cor-fundo', 'hover das perguntas: marca sobre marca-suave já conferido; título aberto', 4.5],
  ['cor-sobre-marca', 'fase-1', 'números das etapas 1 a 4', 4.5],
  ['cor-sobre-marca', 'fase-2', 'número da etapa 5', 4.5],
  ['cor-sobre-marca', 'fase-3', 'número da etapa 6', 4.5],
  ['cor-sobre-marca', 'fase-4', 'número da etapa 7', 4.5],
  ['cor-erro', 'cor-superficie', 'mensagem de erro do formulário', 4.5],
  ['cor-borda-campo', 'cor-superficie', 'borda dos campos', 3],
  ['cor-foco', 'cor-fundo', 'contorno de foco', 3],
  ['cor-foco', 'cor-superficie', 'contorno de foco em cartões', 3],
  ['cor-foco', 'cor-superficie-suave', 'contorno de foco na chamada final', 3],
  ['cor-sol', 'cor-escuro', 'Sol sobre ameixa: foco e barra na faixa escura', 3],
  ['cor-sol', 'cor-marca', 'detalhe em Sol nos ícones sobre ameixa', 3],
  ['cor-sol', 'cor-escuro-claro', 'foco em Sol no trecho mais claro do degradê', 3],
  ['cor-sobre-escuro', 'cor-escuro-claro', 'texto no trecho mais claro do degradê', 4.5],
  ['cor-sol', 'cor-escuro-fundo', 'missão 10: slogan e foco em Sol no rodapé', 4.5],
  ['cor-sobre-escuro', 'cor-escuro-fundo', 'missão 10: links do rodapé', 4.5],
  ['cor-sobre-escuro-suave', 'cor-escuro-fundo', 'missão 10: cidade e copyright no rodapé', 4.5],
  ['cor-sobre-escuro-suave', 'cor-escuro-2', 'missão 10: rótulos dos fluxogramas no painel', 4.5],
  ['cor-sol', 'cor-escuro-2', 'missão 10: cabeçalho da tabela e foco no painel dos fluxogramas', 3],
  ['cor-destaque', 'cor-superficie', 'missão 10: rótulo Entrega nos cartões', 4.5],
  ['cor-destaque', 'cor-fundo', 'missão 10: rótulo Entrega e marcadores do impacto', 4.5],
  ['cor-marca', 'cor-fundo', 'missão 10: link da matéria na citação', 4.5],
  ['cor-sobre-escuro-suave', 'cor-escuro-claro', 'texto secundário (lavanda) no trecho mais claro', 4.5],
  ['cor-sobre-escuro-suave', 'brilho', 'lavanda sob o brilho Sol (pior caso)', 4.5],
  ['cor-sobre-escuro-suave', 'cor-escuro-fundo', 'lavanda no fim do degradê', 4.5],
  ['cor-destaque', 'cor-superficie', 'ouro queimado em cartões', 4.5],
  ['cor-destaque', 'cor-superficie-suave', 'barra de destaque na chamada final', 3],
  ['cor-ouro-logo', 'cor-fundo', 'losango do logo sobre névoa', 3],
  ['cor-texto', 'cor-superficie', 'título e botão da faixa de logos', 4.5],
  ['cor-texto-suave', 'cor-superficie', 'nota da faixa de logos', 4.5],
  ['cor-borda-campo', 'cor-superficie', 'borda do botão Pausar', 3],
  ['cor-marca', 'cor-sol', 'check ameixa no ponto Sol do desenho do topo', 3],
  ['cor-sol', 'cor-marca', 'ponto Sol na linha ativa do desenho do topo', 3],
  ['cor-sobre-escuro', 'cor-escuro-2', 'texto das tarefas no exemplo de fluxo', 4.5],
  ['cor-sobre-escuro-suave', 'cor-marca', 'rótulos, raias e nota no exemplo de fluxo', 4.5],
  ['cor-sobre-escuro-suave', 'cor-escuro-2', 'borda das tarefas no exemplo de fluxo', 3],
  ['cor-marca', 'cor-sol', 'texto da tarefa do sistema (Sol) no exemplo', 4.5],
  ['cor-sobre-escuro', 'cor-marca', 'evento e losango no exemplo de fluxo', 3],
  ['cor-destaque', 'cor-superficie', 'barra dos cartões em destaque', 3],
  ['cor-marca', 'cor-superficie', 'borda dos cartões em destaque', 3],
  ['fase-2', 'cor-fundo', 'trecho da linha do tempo na fase Direção', 3],
  ['fase-3', 'cor-fundo', 'trecho da linha do tempo na fase Desenho', 3],
  ['fase-4', 'cor-fundo', 'trecho da linha do tempo na fase Implantação', 3],
  ['fase-1', 'cor-fundo', 'número da etapa ainda não alcançada (linha animada), fase 1', 4.5],
  ['fase-2', 'cor-fundo', 'número da etapa ainda não alcançada, fase 2', 4.5],
  ['fase-3', 'cor-fundo', 'número da etapa ainda não alcançada, fase 3', 4.5],
  ['fase-4', 'cor-fundo', 'número da etapa ainda não alcançada, fase 4', 4.5],
  ['cor-texto', 'cor-superficie', 'botão Pausar animação', 4.5],
  ['cor-borda-campo', 'cor-fundo', 'borda do botão Pausar animação sobre a página', 3],
  ['cor-sobre-escuro', 'cor-marca', 'botão Ver de novo sobre o painel do exemplo', 4.5],
  ['cor-sobre-escuro-suave', 'cor-escuro-2', 'descrição dentro do pilar (Empresa organizada)', 4.5],
  ['cor-sobre-escuro', 'cor-escuro-2', 'título dentro do pilar', 4.5],
  ['cor-sol', 'cor-escuro-claro', 'slogan do rodapé em Sol (texto), trecho mais claro', 4.5],
  ['cor-sol', 'cor-escuro-fundo', 'slogan do rodapé em Sol (texto), fim do degradê', 4.5],
  ['cor-sol', 'brilho', 'slogan do rodapé em Sol sob o brilho Sol (pior caso)', 4.5],
  ['cor-sobre-escuro', 'cor-escuro-claro', 'número do WhatsApp e botão Aviso de privacidade no rodapé', 4.5],
  ['cor-sobre-escuro-suave', 'cor-escuro-claro', 'borda do botão Aviso de privacidade', 3],
  ['cor-texto-suave', 'cor-fundo', 'botões Pausar animação e Retomar animação (cinza sobre névoa)', 4.5],
  ['cor-texto-suave', 'cor-superficie', 'botões Pausar e Retomar da faixa (cinza sobre branco)', 4.5],
  ['cor-sobre-escuro-suave', 'cor-marca', 'botão Ver de novo (cinza claro sobre ameixa) e nota em itálico', 4.5],
  ['cor-sol', 'cor-marca', 'Ver de novo com o mouse e foco no painel do exemplo', 4.5],
  // Cabeçalho escuro, destaque do título e novos fundos (02/12/2026)
  ['cor-sobre-escuro', 'cor-marca', 'menu, Contato e logo no começo do degradê do cabeçalho', 4.5],
  ['cor-sobre-escuro', 'cor-roxo-medio', 'menu e Contato no fim do degradê do cabeçalho (pior caso)', 4.5],
  ['cor-sobre-escuro-suave', 'cor-marca', 'subtítulo do logo (lavanda) no começo do degradê', 4.5],
  ['cor-sobre-escuro-suave', 'cor-roxo-medio', 'lavanda no fim do degradê do cabeçalho', 4.5],
  ['cor-sol', 'cor-roxo-medio', 'hover do menu e foco em Sol no fim do degradê do cabeçalho', 4.5],
  ['cor-sol', 'cor-marca', 'losango do logo, hover do menu e foco no começo do degradê', 4.5],
  ['cor-marca', 'cor-sobre-escuro', 'Contato com o mouse em cima (ameixa sobre névoa)', 4.5],
  ['cor-marca', 'cor-sobre-escuro-suave', 'Contato pressionado (ameixa sobre lavanda)', 4.5],
  ['cor-destaque', 'cor-fundo', 'palavras em destaque do título do topo (texto grande; mínimo AA de texto comum)', 4.5],
  ['cor-texto', 'cor-marca-suave', 'títulos e texto das seções em lilás (exemplo e sobre)', 4.5],
  ['cor-texto-suave', 'cor-marca-suave', 'texto secundário nas seções em lilás', 4.5],
  ['cor-destaque', 'cor-marca-suave', 'etiqueta Exemplo sobre o lilás', 4.5],
  ['cor-marca', 'cor-marca-suave', 'títulos do exemplo e do sobre em ameixa sobre o lilás', 4.5],
  ['cor-foco', 'cor-marca-suave', 'contorno de foco nas seções em lilás', 3],
  ['cor-sol', 'cor-escuro-fundo', 'fecho e marcadores em Sol na seção do problema (fim do degradê)', 4.5],
];

// Pior caso do brilho: 10% de Sol (marca.css, --cor-brilho) sobre o ameixa claro do degradê.
if (cores['cor-sol'] && cores['cor-escuro-claro']) {
  cores.brilho = '#' + [1, 3, 5].map((i) => Math.round(0.1 * parseInt(cores['cor-sol'].slice(i, i + 2), 16) + 0.9 * parseInt(cores['cor-escuro-claro'].slice(i, i + 2), 16)).toString(16).padStart(2, '0')).join('');
}

// Fundos BPMN (missão 06): pior caso é o traço (cor plena na opacidade de marca.css) sob o texto.
const num = Object.fromEntries([...css.matchAll(/--(bpmn-[\w-]+):\s*([\d.]+)\s*;/g)].map((m) => [m[1], Number(m[2])]));
const mistura = (frente, fundo, a) => '#' + [1, 3, 5].map((i) => Math.round(a * parseInt(frente.slice(i, i + 2), 16) + (1 - a) * parseInt(fundo.slice(i, i + 2), 16)).toString(16).padStart(2, '0')).join('');
if (num['bpmn-claro'] !== undefined) {
  cores['bpmn-claro-estrutura'] = mistura(cores['cor-marca'], cores['cor-fundo'], num['bpmn-claro']);
  cores['bpmn-claro-caminho'] = mistura(cores['cor-destaque'], cores['cor-fundo'], num['bpmn-claro-caminho']);
  cores['bpmn-escuro-estrutura'] = mistura(cores['cor-sobre-escuro'], cores['cor-escuro-claro'], num['bpmn-escuro']);
  cores['bpmn-escuro-caminho'] = mistura(cores['cor-sol'], cores['cor-escuro-claro'], num['bpmn-escuro-caminho']);
  cores['bpmn-escuro-caminho-brilho'] = mistura(cores['cor-sol'], cores.brilho, num['bpmn-escuro-caminho']);
  PARES.push(
    ['cor-texto', 'bpmn-claro-estrutura', 'título sobre o traço do fundo BPMN claro', 4.5],
    ['cor-texto-suave', 'bpmn-claro-estrutura', 'texto secundário sobre o traço do fundo BPMN claro', 4.5],
    ['cor-texto', 'bpmn-claro-caminho', 'título sobre o caminho em ouro do fundo BPMN claro', 4.5],
    ['cor-texto-suave', 'bpmn-claro-caminho', 'texto secundário sobre o caminho em ouro do fundo BPMN claro', 4.5],
    ['cor-sobre-escuro', 'bpmn-escuro-estrutura', 'texto sobre o traço do fundo BPMN escuro', 4.5],
    ['cor-sobre-escuro-suave', 'bpmn-escuro-estrutura', 'texto secundário sobre o traço do fundo BPMN escuro', 4.5],
    ['cor-sobre-escuro', 'bpmn-escuro-caminho', 'texto sobre o caminho em Sol do fundo BPMN escuro', 4.5],
    ['cor-sobre-escuro-suave', 'bpmn-escuro-caminho', 'texto secundário sobre o caminho em Sol do fundo BPMN escuro', 4.5],
    ['cor-sobre-escuro-suave', 'bpmn-escuro-caminho-brilho', 'texto secundário: caminho em Sol sob o brilho (pior caso)', 4.5],
  );
}

// Missão 09: faixa do copyright (quase preto a 88% sobre o degradê do rodapé; pior caso no trecho mais claro).
cores['faixa-rodape'] = mistura(cores['cor-escuro-fundo'], cores['cor-escuro-claro'], 0.88);
PARES.push(
  ['cor-sobre-escuro-suave', 'faixa-rodape', 'copyright na faixa inferior do rodapé', 4.5],
  ['cor-destaque', 'cor-superficie', 'rótulo editorial dos cards de citação (dourado em detalhe)', 4.5],
  ['cor-texto', 'cor-superficie', 'citação nos cards da seção impacto', 4.5],
  ['cor-texto-suave', 'cor-superficie', 'atribuição e texto da Alinha nos cards', 4.5],
  ['cor-texto-suave', 'cor-superficie-suave', 'nome do veículo na barra da janela', 4.5],
  ['cor-marca', 'cor-superficie', 'link Ler no veículo e rótulo Como atuo nesse ponto', 4.5],
  ['cor-destaque', 'cor-superficie', 'fio dourado à esquerda da citação', 3],
  ['cor-marca', 'cor-fundo', 'fecho da seção impacto', 4.5],
  ['cor-texto-suave', 'cor-fundo', 'introdução e nota da seção impacto', 4.5],
);

// Revisão 11 (06/12/2026): abertura em branco, cartão e leitor da matéria, metodologia em texto e monitor do painel.
if (num['bpmn-claro'] !== undefined) {
  cores['bpmn-branco-estrutura'] = mistura(cores['cor-marca'], cores['cor-superficie'], num['bpmn-claro']);
  cores['bpmn-branco-caminho'] = mistura(cores['cor-destaque'], cores['cor-superficie'], num['bpmn-claro-caminho']);
}
PARES.push(
  ['cor-texto', 'cor-superficie', 'revisão 11: título e texto da abertura em branco', 4.5],
  ['cor-destaque', 'cor-superficie', 'revisão 11: expressão em destaque do título da abertura', 4.5],
  ['cor-texto', 'bpmn-branco-estrutura', 'revisão 11: texto da abertura sobre o traço do fundo BPMN (branco)', 4.5],
  ['cor-texto-suave', 'bpmn-branco-caminho', 'revisão 11: texto secundário da abertura sobre o caminho em ouro (branco)', 4.5],
  ['cor-marca', 'cor-superficie', 'revisão 11: texto e contorno do botão Ler o resumo da matéria', 4.5],
  ['cor-marca-forte', 'cor-marca-suave', 'revisão 11: botão da matéria com o mouse em cima', 4.5],
  ['cor-foco', 'cor-superficie', 'revisão 11: contorno de foco sobre branco (cartão, leitor, formulário)', 3],
  ['cor-sobre-marca', 'cor-marca', 'revisão 11: botão Fechar do leitor', 4.5],
  ['cor-texto', 'cor-marca-suave', 'revisão 11: aviso do modo resumo no leitor', 4.5],
  ['cor-sol', 'cor-escuro-2', 'revisão 11: número dos passos AS IS e TO BE e seta em Sol', 4.5],
  ['cor-sobre-escuro', 'cor-escuro-2', 'revisão 11: títulos dos passos AS IS e TO BE', 4.5],
  ['cor-sobre-escuro', 'cor-roxo-medio', 'revisão 11: título Painel do projeto no fim do degradê da barra do monitor', 4.5],
  ['cor-texto', 'cor-superficie-suave', 'revisão 11: títulos das colunas do quadro', 4.5],
  ['cor-texto', 'cor-superficie', 'revisão 11: nomes nos cartões do quadro', 4.5],
  ['cor-borda-campo', 'cor-superficie', 'revisão 11: faixa lateral dos cartões em A fazer', 3],
  ['cor-destaque', 'cor-superficie', 'revisão 11: faixa lateral dos cartões em Em andamento', 3],
  ['cor-marca', 'cor-superficie', 'revisão 11: faixa lateral dos cartões em Concluído', 3],
  ['cor-sol', 'cor-marca', 'revisão 11: marca de conclusão (check Sol sobre ameixa)', 3],
  ['cor-marca', 'cor-superficie-suave', 'revisão 11: marca de conclusão sobre a coluna lilás', 3],
);

// Missão 09: o fundo BPMN é só textura. A linha do fundo precisa ser visivelmente mais fraca que qualquer borda
// de componente: comparamos o contraste de cada traço com o fundo da seção ao da borda mais fraca da página ali.
const MAIS_FRACO = [
  ['bpmn-claro-estrutura', 'cor-fundo', 'cor-linha', 'traço do fundo claro x borda de cartões e divisórias'],
  ['bpmn-claro-caminho', 'cor-fundo', 'cor-linha', 'caminho em ouro do fundo claro x borda de cartões'],
  ['bpmn-escuro-traco', 'cor-escuro', 'linha-escura', 'traço do fundo escuro x contorno dos pilares (névoa a 15%)'],
  ['bpmn-escuro-caminho-traco', 'cor-escuro', 'linha-escura', 'caminho em Sol do fundo escuro x contorno dos pilares'],
];
cores['bpmn-escuro-traco'] = mistura(cores['cor-sobre-escuro'], cores['cor-escuro'], num['bpmn-escuro']);
cores['bpmn-escuro-caminho-traco'] = mistura(cores['cor-sol'], cores['cor-escuro'], num['bpmn-escuro-caminho']);
cores['linha-escura'] = mistura(cores['cor-sobre-marca'], cores['cor-escuro'], 0.15);
let falhasFraco = 0;
for (const [traco, fundo, borda, uso] of MAIS_FRACO) {
  const rt = razao(cores[traco], cores[fundo]);
  const rb = razao(cores[borda], cores[fundo]);
  const ok = rt < rb;
  if (!ok) falhasFraco++;
  console.log(`${ok ? 'OK   ' : 'FALHA'}  ${rt.toFixed(2)}:1 < ${rb.toFixed(2)}:1  mais fraco que a borda: ${uso}`);
}
let falhas = falhasFraco;
for (const [frente, fundo, uso, minimo] of PARES) {
  if (!cores[frente] || !cores[fundo]) {
    console.log(`FALTA  variável --${!cores[frente] ? frente : fundo} em marca.css`);
    falhas++;
    continue;
  }
  const r = razao(cores[frente], cores[fundo]);
  const ok = r >= minimo;
  if (!ok) falhas++;
  console.log(`${ok ? 'OK   ' : 'FALHA'}  ${r.toFixed(2).padStart(5)}:1 (mín. ${minimo})  ${uso}: ${cores[frente]} sobre ${cores[fundo]}`);
}
console.log(falhas ? `\n${falhas} par(es) abaixo do mínimo AA.` : '\nTodos os pares atendem ao nível AA.');
process.exit(falhas ? 1 : 0);
