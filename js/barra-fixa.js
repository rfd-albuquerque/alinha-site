// Barra de WhatsApp fixa no celular: aparece depois que o botão do topo sai da tela e some quando o contato
// (seção final ou rodapé) está à vista. Sem JavaScript fica oculta. Sem dependências.
(function () {
  'use strict';

  var barra = document.querySelector('[data-barra-fixa]');
  var topo = document.querySelector('[data-origem="topo"]');
  var contato = document.getElementById('contato');
  var rodape = document.querySelector('.rodape');
  if (!barra || !topo || !('IntersectionObserver' in window)) return;

  var topoVisivel = true;
  var contatoVisivel = false;
  var rodapeVisivel = false;
  var topoAcima = false;

  function atualizar() {
    var mostrar = !topoVisivel && topoAcima && !contatoVisivel && !rodapeVisivel;
    if (mostrar) barra.hidden = false;
    // O quadro seguinte aplica a classe, para a transição valer também na primeira aparição.
    window.requestAnimationFrame(function () {
      barra.classList.toggle('barra-fixa--ativa', mostrar);
    });
  }

  function observar(alvo, aoMudar) {
    if (!alvo) return;
    new IntersectionObserver(function (entradas) {
      aoMudar(entradas[entradas.length - 1]);
      atualizar();
    }).observe(alvo);
  }

  observar(topo, function (e) { topoVisivel = e.isIntersecting; topoAcima = e.boundingClientRect.bottom < 0; });
  observar(contato, function (e) { contatoVisivel = e.isIntersecting; });
  observar(rodape, function (e) { rodapeVisivel = e.isIntersecting; });
})();
