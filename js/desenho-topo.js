// Desenho do topo ("Do papel ao sistema"): uma sequência única, montada com a Web Animations API. Sem dependências.
//   1. A folha sobe e recebe as anotações (a câmera está perto, só na folha).
//   2. A câmera se afasta e o fluxo BPMN surge da esquerda para a direita.
//   3. Uma ficha percorre o fluxo até a decisão e desce numa seta para a tela do sistema.
//   4. No quadro, os cartões mudam de coluna e o último ganha o check Lima.
// O HTML traz o estado final. Sem JavaScript, sem Web Animations ou com menos movimento pedido, o desenho fica nele.
// A sequência dura cerca de 8 s e depois repousa uns 5 s antes de recomeçar; por isso há botão de pausa (WCAG 2.2.2),
// que fica sempre à vista. Começa quando o desenho entra na tela; pausa quando ele sai ou a aba fica oculta.
(function () {
  'use strict';

  var svg = document.querySelector('.topo__desenho .desenho');
  var botao = document.querySelector('.desenho__pausa');
  if (!svg || !botao || typeof svg.animate !== 'function' || !('IntersectionObserver' in window)) return;

  var textoPausar = botao.getAttribute('data-pausar') || 'Pausar animação';
  var textoRetomar = botao.getAttribute('data-continuar') || 'Retomar animação';
  var poucoMovimento = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  if (poucoMovimento && poucoMovimento.matches) return;

  var SAI = 'cubic-bezier(0.23, 1, 0.32, 1)';       // ease-out forte (mesmo token de marca.css)
  var MOVE = 'cubic-bezier(0.77, 0, 0.175, 1)';     // ease-in-out forte, para o que se move na tela
  var K = 0.78;                                     // escala de tempo da sequência inteira
  var lista = [];
  var iniciada = false;
  var terminou = false;
  var pausadoPelaPessoa = false;
  var foraDaTela = false;
  var abaOculta = document.hidden === true;

  function tudo(sel) { return Array.prototype.slice.call(svg.querySelectorAll(sel)); }

  // Cria uma animação parada no primeiro quadro (fill: both mantém o estado inicial até a hora dela).
  function anima(alvos, quadros, em, duracao, curva) {
    (Array.isArray(alvos) ? alvos : tudo(alvos)).forEach(function (el) {
      var a = el.animate(quadros, { delay: Math.round(em * K), duration: Math.round(duracao * K), easing: curva || SAI, fill: 'both' });
      a.pause();
      lista.push(a);
    });
  }
  function traco(alvos, em, duracao) { anima(alvos, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], em, duracao); }
  function aparece(alvos, em, duracao) { anima(alvos, [{ opacity: 0 }, { opacity: 1 }], em, duracao); }

  function montar() {
    // 0. Câmera: perto da folha (2x) e depois afastada.
    anima('.d-camera', [{ transform: 'translate(80px, -82px) scale(2)' }, { transform: 'none' }], 2500, 1000, MOVE);

    // 1. A folha sobe; o título é digitado letra a letra (passos), com cursor de texto; depois as anotações são escritas.
    anima('.d-folha', [{ transform: 'translateY(80px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 0, 800);
    var escritas = tudo('.d-escrita');
    anima([escritas[0]], [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], 650, 750, 'steps(9, end)');
    anima('.d-caret', [{ opacity: 1, transform: 'translateX(-62px)', offset: 0 }, { opacity: 1, transform: 'translateX(0)', offset: 0.9 }, { opacity: 0, transform: 'translateX(0)', offset: 1 }], 650, 950, 'steps(9, end)');
    var emEscrita = [0, 1450, 1650, 1850, 2050, 2200, 2300];
    var duEscrita = [0, 380, 360, 340, 340, 300, 280];
    escritas.forEach(function (el, i) { if (i > 0) traco([el], emEscrita[i], duEscrita[i]); });
    tudo('.d-caixa').forEach(function (el, i) { aparece([el], 1500 + i * 200, 200); });

    // 2. O fluxo surge da esquerda para a direita; cada trecho desenha a ligação e a ponta da seta chega no fim.
    for (var n = 1; n <= 5; n++) {
      var em = 3100 + (n - 1) * 250;
      var g = '.est-' + n;
      anima(g, [{ opacity: 0, transform: 'translateX(-8px)' }, { opacity: 1, transform: 'none' }], em, 320);
      traco(g + ' .d-ligacao', em, 280);
      aparece(g + ' .d-ponta', em + 220, 100);
    }

    // 3. A ficha percorre o fluxo até a decisão e desce; a seta para baixo se desenha logo atrás.
    anima('.d-ficha', [
      { transform: 'translate(0, 0)', opacity: 0, offset: 0 },
      { transform: 'translate(0, 0)', opacity: 1, offset: 0.06, easing: MOVE },
      { transform: 'translate(148px, 0)', opacity: 1, offset: 0.62, easing: SAI },
      { transform: 'translate(148px, 56px)', opacity: 1, offset: 0.92 },
      { transform: 'translate(148px, 56px)', opacity: 0, offset: 1 }
    ], 4500, 1250, 'linear');
    anima('.est-6', [{ opacity: 0 }, { opacity: 1 }], 5250, 250);
    traco('.est-6 .d-ligacao', 5250, 350);
    aparece('.est-6 .d-ponta', 5500, 100);

    // 4. O notebook se desenha: o contorno corre com um brilho Lima na frente, a tela se enche de baixo para cima e a base abre.
    anima('.d-tela-grupo', [{ opacity: 0 }, { opacity: 1 }], 5450, 60, 'linear');
    traco('.d-contorno', 5500, 950);
    anima('.d-brilho', [{ opacity: 1, strokeDashoffset: 0.07 }, { opacity: 1, strokeDashoffset: -1, offset: 0.97 }, { opacity: 0, strokeDashoffset: -1 }], 5500, 950, SAI);
    anima('.d-tela-fundo', [{ transform: 'scaleY(0)' }, { transform: 'none' }], 6050, 500, MOVE);
    anima('.d-base', [{ transform: 'scaleX(0)' }, { transform: 'none' }], 6150, 450, MOVE);
    anima('.d-base-entalhe', [{ opacity: 0 }, { opacity: 1 }], 6450, 150);
    aparece('.d-tela-barra', 6450, 200);
    aparece('.d-ponto', 6550, 200);
    anima('.d-coluna', [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], 6550, 350);
    aparece('.d-marca, .d-titulo-coluna', 6850, 220);
    ['.k-d', '.k-t', '.k-f', '.k-c'].forEach(function (c, i) { aparece(c, 7000 + i * 110, 280); });

    // 5. Um cursor arrasta os cartões de coluna em coluna: o cartão sobe um pouco ao ser pego e assenta ao ser solto.
    //    Tempos absolutos (ms, antes da escala K): o cursor e o cartão que ele segura usam os mesmos instantes.
    var PEGA = ' scale(1.06)';
    var C_CHEGA = 8140, C_PEGA = 8250, C_ARRASTA = 8300, C_SOLTA = 8780, C_FIM = 8876;        // cartão da última coluna
    var D_CHEGA = 9420, D_PEGA = 9530, D_ARRASTA = 9580, D_SOLTA = 10060, D_FIM = 10156;      // cartão do meio
    var CUR0 = 7500, CUR1 = 10700;
    function kf(inicio, fim, t) { return (t - inicio) / (fim - inicio); }
    function cur(t, x, y, extra, op, curva) {
      var q = { transform: 'translate(' + x + 'px, ' + y + 'px)' + (extra || ''), opacity: op === undefined ? 1 : op, offset: kf(CUR0, CUR1, t) };
      if (curva) q.easing = curva;
      return q;
    }
    anima('.d-cursor', [
      cur(CUR0, 540, 392, '', 0),
      cur(7600, 520, 380, '', 1, MOVE),
      cur(C_CHEGA, 380, 262),
      cur(C_PEGA, 380, 262, ' scale(0.88)'),
      cur(C_ARRASTA, 380, 262, ' scale(0.88)', 1, MOVE),
      cur(C_SOLTA, 490, 262, ' scale(0.88)'),
      cur(C_FIM, 490, 262, '', 1, MOVE),
      cur(D_CHEGA, 262, 262),
      cur(D_PEGA, 262, 262, ' scale(0.88)'),
      cur(D_ARRASTA, 262, 262, ' scale(0.88)', 1, MOVE),
      cur(D_SOLTA, 372, 262, ' scale(0.88)'),
      cur(D_FIM, 372, 262),
      cur(CUR1, 430, 330, '', 0)
    ], CUR0, CUR1 - CUR0, SAI);
    function carrega(inicio, fim, pega, arrasta, solta, soltou) {
      return [
        { transform: 'translate(-110px, 0)', offset: 0 },
        { transform: 'translate(-110px, 0)', offset: kf(inicio, fim, pega) },
        { transform: 'translate(-110px, 0)' + PEGA, offset: kf(inicio, fim, arrasta), easing: MOVE },
        { transform: 'translate(0, 0)' + PEGA, offset: kf(inicio, fim, solta) },
        { transform: 'none', offset: kf(inicio, fim, soltou) },
        { transform: 'none', offset: 1 }
      ];
    }
    anima('.k-c', carrega(7500, 9000, C_PEGA, C_ARRASTA, C_SOLTA, C_FIM), 7500, 1500, SAI);
    anima('.k-d', carrega(7500, 10300, D_PEGA, D_ARRASTA, D_SOLTA, D_FIM), 7500, 2800, SAI);
    anima('.d-check-grupo', [{ transform: 'scale(0.4)', opacity: 0 }, { transform: 'scale(1.15)', opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }], C_FIM, 360);
    // Os cartões de baixo sobem para fechar o vão deixado pelo cartão que saiu.
    anima(['.k-t', '.k-f'].map(function (q) { return svg.querySelector(q); }), [{ transform: 'translate(0, 38px)' }, { transform: 'none' }], D_PEGA + 100, 460, MOVE);

    // 6. Repouso e recomeço: o quadro pronto fica à vista por alguns segundos, o desenho some devagar e volta à folha.
    //    O intervalo longo (e o botão de pausa) evitam que o laço canse.
    var FIM = CUR1, REPOUSO = 5000, SOME = 700, VAZIO = 500, TOTAL = FIM + REPOUSO + SOME + VAZIO;
    anima([svg], [
      { opacity: 1, offset: 0 },
      { opacity: 1, offset: (FIM + REPOUSO) / TOTAL, easing: 'ease-in' },
      { opacity: 0, offset: (FIM + REPOUSO + SOME) / TOTAL },
      { opacity: 0, offset: 1 }
    ], 0, TOTAL, 'linear');
  }

  function tocando() { return iniciada && !terminou && !pausadoPelaPessoa && !foraDaTela && !abaOculta; }

  function sincronizar() {
    if (!iniciada || terminou) return;
    lista.forEach(function (a) { if (tocando()) a.play(); else a.pause(); });
    botao.textContent = pausadoPelaPessoa ? textoRetomar : textoPausar;
  }

  function encerrar() {
    terminou = true;
    botao.hidden = true;
  }

  // Ao fim do repouso a sequência volta ao primeiro quadro e recomeça (a cada volta, só se o desenho estiver à vista).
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
    botao.hidden = false;
    sincronizar();
    acompanhar(lista.reduce(function (maior, a) { return a.effect.getComputedTiming().endTime > maior.effect.getComputedTiming().endTime ? a : maior; }));
  }

  botao.addEventListener('click', function () {
    pausadoPelaPessoa = !pausadoPelaPessoa;
    sincronizar();
  });

  document.addEventListener('visibilitychange', function () {
    abaOculta = document.hidden === true;
    sincronizar();
  });

  // Se a pessoa pedir menos movimento no meio da sequência, o desenho vai direto ao estado final.
  function aoMudarMovimento() {
    if (!poucoMovimento.matches) return;
    lista.forEach(function (a) { a.finish(); a.cancel(); });
    encerrar();
  }
  if (poucoMovimento) {
    if (poucoMovimento.addEventListener) poucoMovimento.addEventListener('change', aoMudarMovimento);
    else if (poucoMovimento.addListener) poucoMovimento.addListener(aoMudarMovimento);
  }

  montar();
  new IntersectionObserver(function (entradas) {
    var visivel = entradas[entradas.length - 1].isIntersecting;
    foraDaTela = !visivel;
    if (visivel) iniciar();
    sincronizar();
  }, { threshold: 0.4 }).observe(svg);
})();
