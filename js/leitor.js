// Leitor da matéria da ABES num diálogo modal sobre a página (revisão 11). Sem dependências.
// - Abre pelo botão do cartão (clique, toque, Enter ou Espaço); fecha pelo botão "Fechar" ou pela tecla Esc.
// - Fundo inativo (showModal), rolagem da página travada e preservada, foco no corpo do leitor ao abrir e de volta
//   no botão de origem ao fechar.
// - Modo íntegra (data-integra no diálogo): o iframe só é criado no primeiro acionamento, com sandbox sem
//   allow-top-navigation nem allow-popups (o conteúdo navega e rola dentro do leitor, mas não troca a página
//   principal nem abre abas). Modo resumo (atual): só texto local, nenhuma requisição externa.
// Sem JavaScript, os atributos commandfor/command abrem e fecham o diálogo nos navegadores que já os entendem.
(function () {
  'use strict';

  var dialogo = document.querySelector('[data-leitor]');
  var abrir = document.querySelector('[data-leitor-abrir]');
  if (!dialogo || !abrir || typeof dialogo.showModal !== 'function') return;

  var fechar = dialogo.querySelector('[data-leitor-fechar]');
  var corpo = dialogo.querySelector('[data-leitor-corpo]');
  var moldura = dialogo.querySelector('[data-leitor-moldura]');
  var raiz = document.documentElement;
  var origem = null;
  var rolagem = { x: 0, y: 0 };

  // O JavaScript assume o controle: sem os atributos de comando, o clique não abre o diálogo duas vezes.
  [abrir, fechar].forEach(function (el) {
    if (!el) return;
    el.removeAttribute('commandfor');
    el.removeAttribute('command');
  });
  abrir.setAttribute('aria-controls', dialogo.id);

  function criarQuadro() {
    var url = dialogo.getAttribute('data-integra');
    if (!url || !moldura || moldura.querySelector('iframe')) return;
    var quadro = document.createElement('iframe');
    quadro.className = 'leitor__quadro';
    quadro.title = dialogo.getAttribute('data-integra-titulo') || 'Matéria';
    quadro.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms');
    quadro.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    quadro.src = url;
    moldura.appendChild(quadro);
  }

  function abrirLeitor(evento) {
    if (evento) evento.preventDefault();
    if (dialogo.open) return;
    origem = document.activeElement && document.activeElement !== document.body ? document.activeElement : abrir;
    rolagem = { x: window.scrollX, y: window.scrollY };
    criarQuadro();
    raiz.classList.add('leitor-aberto');
    // Clique ou toque (detail > 0): sem contorno no corpo até a primeira tecla. Enter ou Espaço: contorno visível.
    dialogo.classList.toggle('leitor--ponteiro', Boolean(evento && evento.detail > 0));
    dialogo.showModal();
    if (corpo) {
      corpo.scrollTop = 0;
      corpo.focus({ preventScroll: true });
    }
  }

  function fecharLeitor() {
    if (dialogo.open) dialogo.close();
  }

  // Depois de fechar (botão, Esc ou qualquer outro caminho): destrava a rolagem e devolve o foco e a posição.
  dialogo.addEventListener('close', function () {
    raiz.classList.remove('leitor-aberto');
    if (window.scrollX !== rolagem.x || window.scrollY !== rolagem.y) window.scrollTo(rolagem.x, rolagem.y);
    var alvo = origem && document.contains(origem) ? origem : abrir;
    if (alvo && alvo.focus) alvo.focus({ preventScroll: true });
    origem = null;
  });

  dialogo.addEventListener('keydown', function () {
    dialogo.classList.remove('leitor--ponteiro');
  });

  abrir.addEventListener('click', abrirLeitor);
  if (fechar) fechar.addEventListener('click', fecharLeitor);
})();
