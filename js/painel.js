// Monitor com o quadro do projeto (revisão 11): uma passagem curta quando a seção entra na tela. Sem dependências.
// Mesmo padrão do antigo exemplo de fluxo (missão 06): o HTML traz o estado final; este arquivo arma o estado
// inicial e dispara a sequência uma vez, com IntersectionObserver. Sem JavaScript, sem IntersectionObserver ou com
// menos movimento pedido, o quadro fica direto no estado final.
// Sequência (cerca de 3,5 s, abaixo dos 5 s da WCAG 2.2.2, por isso sem botão de pausa):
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
  var SUAVE = 'cubic-bezier(0.16, 1, 0.3, 1)'; // a mesma curva dos cartões e do FAQ (estilo.css)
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

  function rodar() {
    painel.classList.add('monitor--rodando');
    depois(450, function () {
      mover(cartoes[0], listas[2], 750, function () {
        cartoes[0].classList.add('kanban__cartao--feito');
        depois(900, function () {
          mover(cartoes[1], listas[1], 750, function () {
            painel.classList.remove('monitor--armado', 'monitor--rodando');
          });
        });
      });
    });
  }

  function armar() {
    if (reduzido()) {
      parar();
      estadoFinal();
      return;
    }
    if (observador || painel.classList.contains('monitor--rodando')) return;
    estadoInicial();
    painel.classList.add('monitor--armado');
    observador = new IntersectionObserver(function (entradas) {
      if (!entradas[entradas.length - 1].isIntersecting) return;
      observador.disconnect();
      observador = null;
      rodar();
    }, { threshold: 0.6 });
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
