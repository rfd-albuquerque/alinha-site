// Formulário de contato: monta a mensagem no navegador e abre o WhatsApp.
// Nada é guardado nem enviado a servidor. Sem dependências.
// Caixa do formulário: no desktop (a partir de 60rem) fica sempre aberta, como cartão, e o cabeçalho deixa de ser um
// botão; no celular abre recolhida e a pessoa decide. Sem JavaScript, fica aberta. Sem dependências.
(function () {
  'use strict';
  var caixa = document.querySelector('.formulario-caixa');
  if (!caixa || !window.matchMedia) return;
  var resumo = caixa.querySelector('summary');
  var larga = window.matchMedia('(min-width: 60rem)');
  function ajustar() {
    if (larga.matches) {
      caixa.open = true;
      if (resumo) resumo.setAttribute('tabindex', '-1');
    } else {
      caixa.open = false;
      if (resumo) resumo.removeAttribute('tabindex');
    }
  }
  if (resumo) {
    resumo.addEventListener('click', function (evento) { if (larga.matches) evento.preventDefault(); });
    resumo.addEventListener('keydown', function (evento) { if (larga.matches && (evento.key === ' ' || evento.key === 'Enter')) evento.preventDefault(); });
  }
  ajustar();
  if (larga.addEventListener) larga.addEventListener('change', ajustar); else if (larga.addListener) larga.addListener(ajustar);
})();

(function () {
  'use strict';

  var form = document.getElementById('formulario');
  if (!form) return;

  var numero = form.getAttribute('data-whatsapp') || '';
  var modelo = form.getAttribute('data-modelo') || '';
  var textoErro = form.getAttribute('data-erro') || 'Preencha este campo.';
  if (!/^\d{10,15}$/.test(numero) || !modelo) return; // sem dados válidos, fica o envio padrão (mensagem do botão final)

  var campos = [
    { chave: 'nome', el: document.getElementById('campo-nome'), erro: document.getElementById('erro-nome') },
    { chave: 'empresa', el: document.getElementById('campo-empresa'), erro: document.getElementById('erro-empresa') },
    { chave: 'necessidade', el: document.getElementById('campo-necessidade'), erro: document.getElementById('erro-necessidade') }
  ];

  // Remove caracteres de controle e invisíveis, junta espaços e respeita o limite do campo.
  // Na caixa de texto (quebras = true) as quebras de linha ficam, com no máximo uma linha em branco seguida.
  // Acentos e símbolos (como &) passam intactos: a mensagem inteira é codificada uma única vez, no envio.
  var CONTROLE = new RegExp('[\u0000-\u0009\u000B-\u001F\u007F-\u009F\u200B-\u200F\u2028-\u202E\u2060-\u206F]', 'g');
  function limpar(valor, limite, quebras) {
    var texto = String(valor).replace(/\r\n?/g, '\n');
    if (!quebras) texto = texto.replace(/\n/g, ' ');
    return texto
      .replace(CONTROLE, ' ')
      .split('\n')
      .map(function (linha) { return linha.replace(/\s+/g, ' ').trim(); })
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
      .slice(0, limite);
  }

  function marcarErro(campo, temErro) {
    campo.el.setAttribute('aria-invalid', temErro ? 'true' : 'false');
    campo.erro.textContent = temErro ? textoErro : '';
    campo.erro.hidden = !temErro;
  }

  campos.forEach(function (campo) {
    campo.el.addEventListener('input', function () {
      if (campo.el.getAttribute('aria-invalid') === 'true' && limpar(campo.el.value, 1000)) marcarErro(campo, false);
    });
  });

  form.addEventListener('submit', function (evento) {
    evento.preventDefault();

    var valores = {};
    var primeiroInvalido = null;
    campos.forEach(function (campo) {
      var limite = Number(campo.el.getAttribute('maxlength')) || 500;
      var valor = limpar(campo.el.value, limite, campo.el.tagName === 'TEXTAREA');
      valores[campo.chave] = valor;
      marcarErro(campo, !valor);
      if (!valor && !primeiroInvalido) primeiroInvalido = campo.el;
    });
    if (primeiroInvalido) {
      primeiroInvalido.focus();
      return;
    }

    // Substituição em uma passada só: o que a pessoa digitou não é reinterpretado como marcador.
    var texto = modelo.replace(/\{(nome|empresa|necessidade)\}/g, function (_, chave) {
      return valores[chave];
    });
    window.location.assign('https://wa.me/' + numero + '?text=' + encodeURIComponent(texto));
  });
})();
