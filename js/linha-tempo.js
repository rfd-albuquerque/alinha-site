// Linha do "Como funciona": a linha se desenha conforme a rolagem.
// Navegadores com animation-timeline fazem tudo em CSS; este arquivo só liga o modo (classe na linha).
// Nos demais, um IntersectionObserver por etapa marca as etapas alcançadas e a linha avança e volta.
// Sem listener de rolagem. Com menos movimento pedido ou sem JavaScript, a linha fica completa e parada.
(function () {
  'use strict';

  var linha = document.querySelector('.linha-tempo');
  if (!linha) return;

  var poucoMovimento = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var nativo = Boolean(window.CSS && CSS.supports && CSS.supports('animation-timeline: view()'));
  var temObservador = 'IntersectionObserver' in window;
  var etapas = Array.prototype.slice.call(linha.querySelectorAll('.etapa'));
  var fases = Array.prototype.slice.call(linha.querySelectorAll('.fase'));
  var observador = null;

  function reduzido() {
    return Boolean(poucoMovimento && poucoMovimento.matches);
  }

  // A linha de leitura fica a 60% da altura da tela (rootMargin de -40% embaixo).
  function aoCruzar(entradas) {
    var afetadas = [];
    entradas.forEach(function (entrada) {
      var limite = entrada.rootBounds ? entrada.rootBounds.bottom : window.innerHeight * 0.6;
      var alcancada = entrada.boundingClientRect.top < limite;
      entrada.target.classList.toggle('etapa--alcancada', alcancada);
      var fase = entrada.target.parentNode && entrada.target.parentNode.parentNode;
      if (fase && afetadas.indexOf(fase) < 0) afetadas.push(fase);
    });
    afetadas.forEach(function (fase) {
      var total = fase.querySelectorAll('.etapa').length || 1;
      var feitas = fase.querySelectorAll('.etapa--alcancada').length;
      fase.style.setProperty('--progresso', String(feitas / total));
    });
  }

  function desligar() {
    if (observador) observador.disconnect();
    observador = null;
    linha.classList.remove('linha-tempo--viva', 'linha-tempo--nativa', 'linha-tempo--observada');
    etapas.forEach(function (etapa) { etapa.classList.remove('etapa--alcancada'); });
    fases.forEach(function (fase) { fase.style.removeProperty('--progresso'); });
  }

  function ligar() {
    if (reduzido() || (!nativo && !temObservador)) {
      desligar();
      return;
    }
    linha.classList.add('linha-tempo--viva');
    if (nativo) {
      linha.classList.add('linha-tempo--nativa');
      return;
    }
    linha.classList.add('linha-tempo--observada');
    if (observador) return;
    observador = new IntersectionObserver(aoCruzar, { rootMargin: '0px 0px -40% 0px', threshold: 0 });
    etapas.forEach(function (etapa) { observador.observe(etapa); });
  }

  if (poucoMovimento) {
    if (poucoMovimento.addEventListener) poucoMovimento.addEventListener('change', ligar);
    else if (poucoMovimento.addListener) poucoMovimento.addListener(ligar);
  }
  ligar();
})();
