// Faixa de logos: botão Pausar/Continuar (WCAG 2.2.2). A animação é só CSS.
// Sem este arquivo, a faixa roda e pausa com o mouse ou o foco. Sem dependências.
(function () {
  'use strict';

  var secao = document.getElementById('logos');
  var botao = secao && secao.querySelector('.logos__pausa');
  if (!botao) return;

  var textoPausar = botao.getAttribute('data-pausar') || 'Pausar';
  var textoContinuar = botao.getAttribute('data-continuar') || 'Continuar';
  var poucoMovimento = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  function aplicar(pausada) {
    secao.classList.toggle('logos--pausada', pausada);
    botao.textContent = pausada ? textoContinuar : textoPausar;
  }

  // Com pouco movimento pedido, a faixa fica parada e o botão não aparece.
  function atualizarBotao() {
    botao.hidden = Boolean(poucoMovimento && poucoMovimento.matches);
  }

  botao.addEventListener('click', function () {
    aplicar(!secao.classList.contains('logos--pausada'));
  });

  atualizarBotao();
  if (poucoMovimento) {
    if (poucoMovimento.addEventListener) poucoMovimento.addEventListener('change', atualizarBotao);
    else if (poucoMovimento.addListener) poucoMovimento.addListener(atualizarBotao);
  }
})();
