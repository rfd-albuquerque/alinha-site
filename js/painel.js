// Monitor com o quadro do projeto (revisão 11): uma passagem curta quando a seção entra na tela. Sem dependências.
// Mesmo padrão do antigo exemplo de fluxo (missão 06): o HTML traz o estado final; este arquivo arma o estado
// inicial e dispara a sequência uma vez, com IntersectionObserver. Sem JavaScript, sem IntersectionObserver ou com
// menos movimento pedido, o quadro fica direto no estado final.
// Sequência (cerca de 3,5 s, com um cursor que arrasta os cartões), repetida em laço calmo com 5 s de repouso; por isso há botão de pausa (WCAG 2.2.2):
//   1. "Mapeamento do processo" sai de Em andamento e desliza para Concluído; recebe a marca de conclusão.
//   2. Breve pausa.
//   3. "Desenho do novo fluxo" sai de A fazer para Em andamento; "Treinamento da equipe" sobe no lugar dele.
// Um cartão por vez; os demais se acomodam com suavidade (técnica FLIP, Web Animations API).
(function () {
  'use strict';

  var painel = document.querySelector('[data-painel]');
  if (!painel || !('IntersectionObserver' in window)) return;

  var listas = Array.prototype.slice.call(painel.querySelectorAll('.kanban__lista'));
  var cartoes = [0, 1, 2].map(function (i) { return painel.querySelector('[data-cartao="' + i + '"]'); });
  if (listas.length !== 3 || cartoes.some(function (c) { return !c; })) return;

  var poucoMovimento = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var temAnimacao = typeof cartoes[0].animate === 'function';
  var SUAVE = 'cubic-bezier(0.23, 1, 0.32, 1)'; // --ease-out (marca.css), a mesma dos cartões e do FAQ
  var observador = null;
  var relogios = [];
  var animacoes = [];

  function reduzido() {
    return Boolean(poucoMovimento && poucoMovimento.matches);
  }

  function colocar(cartao, lista) {
    lista.appendChild(cartao);
  }

  // Estado final (o mesmo do HTML): A fazer = Treinamento; Em andamento = Desenho; Concluído = Mapeamento, com a marca.
  function estadoFinal() {
    colocar(cartoes[2], listas[0]);
    colocar(cartoes[1], listas[1]);
    colocar(cartoes[0], listas[2]);
    cartoes[0].classList.add('kanban__cartao--feito');
    cartoes.forEach(function (c) { c.classList.remove('kanban__cartao--movendo'); });
  }

  // Estado inicial: A fazer = Desenho e Treinamento; Em andamento = Mapeamento; Concluído vazio.
  function estadoInicial() {
    colocar(cartoes[1], listas[0]);
    colocar(cartoes[2], listas[0]);
    colocar(cartoes[0], listas[1]);
    cartoes[0].classList.remove('kanban__cartao--feito');
  }

  function parar() {
    relogios.forEach(clearTimeout);
    relogios = [];
    animacoes.forEach(function (a) { a.cancel(); });
    animacoes = [];
    cursorAtual = null;
    emCiclo = false;
    if (botao) botao.hidden = true;
    if (observador) observador.disconnect();
    observador = null;
    painel.classList.remove('monitor--armado', 'monitor--rodando');
  }

  function depois(ms, fn) {
    relogios.push(setTimeout(fn, ms));
  }

  // FLIP: mede todos os cartões, muda o cartão de coluna e anima cada um da posição antiga até a nova.
  function mover(cartao, lista, duracao, aoTerminar) {
    var antes = cartoes.map(function (c) { return c.getBoundingClientRect(); });
    colocar(cartao, lista);
    if (!temAnimacao) {
      if (aoTerminar) aoTerminar();
      return;
    }
    cartao.classList.add('kanban__cartao--movendo');
    cartoes.forEach(function (c, i) {
      var agora = c.getBoundingClientRect();
      var dx = antes[i].left - agora.left;
      var dy = antes[i].top - agora.top;
      if (!dx && !dy) return;
      var principal = c === cartao;
      var anim = c.animate(
        [{ transform: 'translate(' + dx + 'px, ' + dy + 'px)' }, { transform: 'none' }],
        { duration: principal ? duracao : Math.round(duracao * 0.7), easing: SUAVE, delay: principal ? 0 : Math.round(duracao * 0.15) }
      );
      animacoes.push(anim);
      if (principal) {
        anim.onfinish = function () {
          cartao.classList.remove('kanban__cartao--movendo');
          if (aoTerminar) aoTerminar();
        };
      }
    });
  }

  // Cursor: chega ao cartão, pega (encolhe um pouco), acompanha o cartão até a coluna nova e solta.
  var cursor = painel.querySelector('.monitor__cursor');
  var tela = painel.querySelector('.monitor__tela');
  function ponto(el) {
    var t = tela.getBoundingClientRect();
    var r = el.getBoundingClientRect();
    return { x: r.left - t.left + r.width * 0.62, y: r.top - t.top + r.height * 0.55 };
  }
  function pos(p, extra) { return 'translate(' + Math.round(p.x) + 'px, ' + Math.round(p.y) + 'px)' + (extra || ''); }
  var cursorAtual = null;
  function cursorAte(alvo, duracao, op) {
    if (!cursor || !temAnimacao) return;
    var de = cursorAtual || { x: tela.clientWidth - 24, y: tela.clientHeight - 14 };
    var a = cursor.animate([{ transform: pos(de), opacity: cursorAtual ? 1 : 0 }, { transform: pos(alvo), opacity: op === undefined ? 1 : op }], { duration: duracao, easing: SUAVE, fill: 'forwards' });
    animacoes.push(a);
    cursorAtual = alvo;
  }
  function cursorToque(extra) {
    if (!cursor || !temAnimacao || !cursorAtual) return;
    animacoes.push(cursor.animate([{ transform: pos(cursorAtual) }, { transform: pos(cursorAtual, extra) }], { duration: 140, easing: SUAVE, fill: 'forwards' }));
  }

  function levar(cartao, lista, duracao, aoTerminar) {
    cursorAte(ponto(cartao), 600);
    depois(620, function () {
      cursorToque(' scale(0.86)');
      depois(150, function () {
        var de = ponto(cartao);
        mover(cartao, lista, duracao, function () { cursorToque(''); if (aoTerminar) aoTerminar(); });
        var para = ponto(cartao);
        if (cursor && temAnimacao) {
          animacoes.push(cursor.animate([{ transform: pos(de, ' scale(0.86)') }, { transform: pos(para, ' scale(0.86)') }], { duration: duracao, easing: SUAVE, fill: 'forwards' }));
          cursorAtual = para;
        }
      });
    });
  }

  // Laço calmo: depois da passagem o quadro pronto fica à vista (REPOUSO), o monitor some devagar e recomeça do estado inicial.
  var REPOUSO = 5000;
  var botao = painel.querySelector('.desenho__pausa');
  var textoPausar = botao ? (botao.getAttribute('data-pausar') || 'Pausar animação') : '';
  var textoRetomar = botao ? (botao.getAttribute('data-continuar') || 'Retomar animação') : '';
  var emCiclo = false, pausadoPelaPessoa = false, visivel = false;

  function fade(de, para, duracao) {
    if (!tela || !temAnimacao) return;
    animacoes.push(tela.animate([{ opacity: de }, { opacity: para }], { duration: duracao, easing: SUAVE, fill: 'forwards' }));
  }

  function rodar() {
    painel.classList.add('monitor--rodando');
    levar(cartoes[0], listas[2], 700, function () {
      cartoes[0].classList.add('kanban__cartao--feito');
      depois(250, function () {
        levar(cartoes[1], listas[1], 700, function () {
          if (cursor && temAnimacao && cursorAtual) {
            animacoes.push(cursor.animate([{ transform: pos(cursorAtual), opacity: 1 }, { transform: pos({ x: cursorAtual.x + 40, y: cursorAtual.y + 30 }), opacity: 0 }], { duration: 400, easing: SUAVE, fill: 'forwards' }));
          }
          painel.classList.remove('monitor--armado', 'monitor--rodando');
          depois(REPOUSO, function () { fade(1, 0, 700); depois(1200, recomecar); });
        });
      });
    });
  }

  function recomecar() {
    animacoes.forEach(function (a) { a.cancel(); });
    animacoes = [];
    cursorAtual = null;
    estadoInicial();
    painel.classList.add('monitor--armado');
    fade(0, 1, 450);
    depois(550, rodar);
  }

  function interromper() {
    relogios.forEach(clearTimeout);
    relogios = [];
    animacoes.forEach(function (a) { a.cancel(); });
    animacoes = [];
    cursorAtual = null;
    emCiclo = false;
    painel.classList.remove('monitor--armado', 'monitor--rodando');
    estadoFinal();
  }

  function comecarCiclo() {
    if (emCiclo || pausadoPelaPessoa || reduzido()) return;
    emCiclo = true;
    if (botao) botao.hidden = false;
    recomecar();
  }

  if (botao) botao.addEventListener('click', function () {
    pausadoPelaPessoa = !pausadoPelaPessoa;
    botao.textContent = pausadoPelaPessoa ? textoRetomar : textoPausar;
    if (pausadoPelaPessoa) interromper(); else if (visivel) comecarCiclo();
  });

  function armar() {
    if (reduzido()) {
      parar();
      estadoFinal();
      return;
    }
    if (observador || emCiclo) return;
    estadoInicial();
    painel.classList.add('monitor--armado');
    observador = new IntersectionObserver(function (entradas) {
      var e = entradas[entradas.length - 1];
      if (e.intersectionRatio >= 0.6) { visivel = true; comecarCiclo(); }
      else if (!e.isIntersecting) { visivel = false; if (emCiclo) interromper(); }
    }, { threshold: [0, 0.6] });
    observador.observe(painel);
  }

  // Se a pessoa pedir menos movimento no meio da passagem, o quadro vai direto ao estado final.
  if (poucoMovimento) {
    var aoMudar = function () { if (reduzido()) { parar(); estadoFinal(); } };
    if (poucoMovimento.addEventListener) poucoMovimento.addEventListener('change', aoMudar);
    else if (poucoMovimento.addListener) poucoMovimento.addListener(aoMudar);
  }
  armar();
})();
