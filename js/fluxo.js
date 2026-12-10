// Desenho do fluxo com raias (seção do método em BPMN): o quadro e as raias se desenham, depois o fluxo surge etapa por etapa,
// cruzando as raias, e uma ficha o percorre até o fim. Depois de uns 5 s de repouso, o desenho some e recomeça (laço calmo, com botão de pausa).
// Web Animations API, sem dependências.
// O HTML traz o estado final: sem JavaScript, sem Web Animations ou com menos movimento, o desenho fica nele.
(function () {
  'use strict';

  var figura = document.querySelector('[data-fluxo]');
  var svg = figura && figura.querySelector('svg');
  if (!svg || typeof svg.animate !== 'function' || !('IntersectionObserver' in window)) return;
  var poucoMovimento = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  if (poucoMovimento && poucoMovimento.matches) return;

  var SAI = 'cubic-bezier(0.23, 1, 0.32, 1)';
  var MOVE = 'cubic-bezier(0.77, 0, 0.175, 1)';
  var K = 0.8;
  var lista = [];

  function tudo(sel) { return Array.prototype.slice.call(svg.querySelectorAll(sel)); }
  function anima(alvos, quadros, em, duracao, curva) {
    (Array.isArray(alvos) ? alvos : tudo(alvos)).forEach(function (el) {
      var a = el.animate(quadros, { delay: Math.round(em * K), duration: Math.round(duracao * K), easing: curva || SAI, fill: 'both' });
      a.pause();
      lista.push(a);
    });
  }
  function traco(alvos, em, duracao) { anima(alvos, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], em, duracao); }

  // Quadro e raias: o contorno se desenha, as divisórias descem, os rótulos (barras) aparecem.
  traco('.f-quadro', 0, 800);
  traco('.f-raia--cabeca', 450, 450);
  tudo('.f-raia:not(.f-raia--cabeca)').forEach(function (el, i) { traco([el], 600 + i * 150, 500); });
  anima('.f-nome rect', [{ opacity: 0, transform: 'scale(0.6)' }, { opacity: 1, transform: 'none' }], 1000, 300);

  // O fluxo: cada passo desenha a ligação (quando há) e a forma entra vinda da esquerda.
  var tempos = [1250, 1550, 1850, 2100, 2100, 2500, 2900, 3250];
  tempos.forEach(function (em, i) {
    var g = '.f-passo--' + (i + 1);
    anima(g, [{ opacity: 0, transform: 'translateX(-8px)' }, { opacity: 1, transform: 'none' }], em, 320);
    traco(g + ' .f-lig', em, 360);
    anima(g + ' .f-ponta', [{ opacity: 0 }, { opacity: 1 }], em + 280, 100);
  });

  // A ficha percorre o caminho principal: raia 1, desce, raia 2, desce, raia 3, fim.
  anima('.f-ficha', [
    { transform: 'translate(0, 0)', opacity: 0, offset: 0 },
    { transform: 'translate(0, 0)', opacity: 1, offset: 0.04, easing: MOVE },
    { transform: 'translate(204px, 0)', opacity: 1, offset: 0.28 },
    { transform: 'translate(204px, 93px)', opacity: 1, offset: 0.42, easing: MOVE },
    { transform: 'translate(469px, 93px)', opacity: 1, offset: 0.62 },
    { transform: 'translate(469px, 186px)', opacity: 1, offset: 0.74, easing: MOVE },
    { transform: 'translate(649px, 186px)', opacity: 1, offset: 0.96 },
    { transform: 'translate(649px, 186px)', opacity: 0, offset: 1 }
  ], 3300, 1500, 'linear');

  // Repouso e recomeço: o fluxo pronto fica à vista, o desenho some devagar e volta ao quadro vazio, sem pressa.
  var FIM = 4800, REPOUSO = 5000, SOME = 700, VAZIO = 500, TOTAL = FIM + REPOUSO + SOME + VAZIO;
  anima([svg], [
    { opacity: 1, offset: 0 },
    { opacity: 1, offset: (FIM + REPOUSO) / TOTAL, easing: 'ease-in' },
    { opacity: 0, offset: (FIM + REPOUSO + SOME) / TOTAL },
    { opacity: 0, offset: 1 }
  ], 0, TOTAL, 'linear');

  var botao = figura.querySelector('.desenho__pausa');
  var iniciada = false, terminou = false, pausadoPelaPessoa = false, foraDaTela = false, abaOculta = document.hidden === true;
  var textoPausar = botao ? (botao.getAttribute('data-pausar') || 'Pausar animação') : '';
  var textoRetomar = botao ? (botao.getAttribute('data-continuar') || 'Retomar animação') : '';
  function sincronizar() {
    if (!iniciada || terminou) return;
    var toca = !pausadoPelaPessoa && !foraDaTela && !abaOculta;
    lista.forEach(function (a) { if (toca) a.play(); else a.pause(); });
    if (botao) botao.textContent = pausadoPelaPessoa ? textoRetomar : textoPausar;
  }
  function acompanhar(ultima) {
    ultima.finished.then(function () {
      if (terminou) return;
      lista.forEach(function (a) { a.currentTime = 0; });
      sincronizar();
      acompanhar(ultima);
    }, function () {});
  }
  function iniciar() {
    if (iniciada) return;
    iniciada = true;
    if (botao) botao.hidden = false;
    sincronizar();
    acompanhar(lista.reduce(function (maior, a) { return a.effect.getComputedTiming().endTime > maior.effect.getComputedTiming().endTime ? a : maior; }));
  }
  if (botao) botao.addEventListener('click', function () { pausadoPelaPessoa = !pausadoPelaPessoa; sincronizar(); });
  document.addEventListener('visibilitychange', function () { abaOculta = document.hidden === true; sincronizar(); });
  function encerrar() { terminou = true; lista.forEach(function (a) { a.finish(); a.cancel(); }); if (botao) botao.hidden = true; }
  if (poucoMovimento) {
    var aoMudar = function () { if (poucoMovimento.matches) encerrar(); };
    if (poucoMovimento.addEventListener) poucoMovimento.addEventListener('change', aoMudar);
    else if (poucoMovimento.addListener) poucoMovimento.addListener(aoMudar);
  }
  new IntersectionObserver(function (entradas) {
    var visivel = entradas[entradas.length - 1].isIntersecting;
    foraDaTela = !visivel;
    if (visivel) iniciar();
    sincronizar();
  }, { threshold: 0.5 }).observe(svg);
})();
