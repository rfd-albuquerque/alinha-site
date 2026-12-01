// Formulário de contato: monta a mensagem no navegador e abre o WhatsApp.
// Nada é guardado nem enviado a servidor. Sem dependências.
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
  var CONTROLE = new RegExp('[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u2028-\u202E\u2060-\u206F]', 'g');
  function limpar(valor, limite) {
    return String(valor)
      .replace(CONTROLE, ' ')
      .replace(/\s+/g, ' ')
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
      var valor = limpar(campo.el.value, limite);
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
