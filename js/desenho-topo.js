// Desenho do topo ("Do papel ao sistema"): ciclo contínuo em CSS, controlado por este arquivo.
// Pausa quando o desenho sai da tela, quando a aba fica oculta e pelo botão (WCAG 2.2.2).
// Com menos movimento pedido ou sem JavaScript, o desenho fica parado no estado final. Sem dependências.
(function () {
  'use strict';

  var svg = document.querySelector('.topo__desenho .desenho');
  var botao = document.querySelector('.desenho__pausa');
  if (!svg || !botao) return;

  var textoPausar = botao.getAttribute('data-pausar') || 'Pausar animação';
  var textoRetomar = botao.getAttribute('data-continuar') || 'Retomar animação';
  var poucoMovimento = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  var pausadoPelaPessoa = false;
  var foraDaTela = false;
  var abaOculta = document.hidden === true;

  function reduzido() {
    return Boolean(poucoMovimento && poucoMovimento.matches);
  }

  function atualizar() {
    var vivo = !reduzido();
    svg.classList.toggle('desenho--vivo', vivo);
    svg.classList.toggle('desenho--pausado', pausadoPelaPessoa || foraDaTela || abaOculta);
    botao.hidden = !vivo;
    botao.textContent = pausadoPelaPessoa ? textoRetomar : textoPausar;
    botao.setAttribute('aria-pressed', pausadoPelaPessoa ? 'true' : 'false');
  }

  botao.addEventListener('click', function () {
    pausadoPelaPessoa = !pausadoPelaPessoa;
    atualizar();
  });

  document.addEventListener('visibilitychange', function () {
    abaOculta = document.hidden === true;
    atualizar();
  });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entradas) {
      foraDaTela = !entradas[entradas.length - 1].isIntersecting;
      atualizar();
    }, { threshold: 0 }).observe(svg);
  }

  if (poucoMovimento) {
    if (poucoMovimento.addEventListener) poucoMovimento.addEventListener('change', atualizar);
    else if (poucoMovimento.addListener) poucoMovimento.addListener(atualizar);
  }

  atualizar();
})();
