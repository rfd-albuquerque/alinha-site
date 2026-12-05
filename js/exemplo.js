// Exemplo de fluxo: o diagrama se monta uma vez, quando entra na tela, e depois fica todo visível.
// "Rever as entregas" repete. As animações são CSS; aqui só se arma o ocultamento e se dispara a montagem.
// Sem JavaScript, com menos movimento pedido ou sem IntersectionObserver, o diagrama fica completo.
(function () {
  'use strict';

  var painel = document.querySelector('.exemplo__painel');
  var botao = painel && painel.querySelector('.exemplo__repetir');
  if (!botao || !('IntersectionObserver' in window)) return;

  var poucoMovimento = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var observador = null;

  function reduzido() {
    return Boolean(poucoMovimento && poucoMovimento.matches);
  }

  function montar() {
    painel.classList.remove('exemplo--rodando');
    void painel.offsetWidth; // reinicia as animações CSS
    painel.classList.add('exemplo--rodando');
    botao.hidden = false;
  }

  function desarmar() {
    if (observador) observador.disconnect();
    observador = null;
    painel.classList.remove('exemplo--armado', 'exemplo--rodando');
    botao.hidden = true;
  }

  function armar() {
    if (reduzido()) {
      desarmar();
      return;
    }
    if (observador) return;
    painel.classList.add('exemplo--armado');
    observador = new IntersectionObserver(function (entradas) {
      if (!entradas[entradas.length - 1].isIntersecting) return;
      observador.disconnect();
      observador = null;
      montar();
    }, { threshold: 0.12 });
    observador.observe(painel);
  }

  botao.addEventListener('click', montar);

  if (poucoMovimento) {
    if (poucoMovimento.addEventListener) poucoMovimento.addEventListener('change', armar);
    else if (poucoMovimento.addListener) poucoMovimento.addListener(armar);
  }
  armar();
})();
