#!/usr/bin/env node
// Gera as páginas do site a partir de config.json, src/textos.json e dos modelos em src/.
// Uso: node scripts/gerar.mjs        (grava os arquivos na raiz do site)
//      node scripts/gerar.mjs --checar (só confere se os arquivos gravados estão atualizados)
// Sem dependências: só Node 18 ou superior.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');

// ---------------------------------------------------------------------------
// Motor de modelos
//   {{caminho}}            texto com escape de HTML
//   {{{caminho}}}          texto cru (só para conteúdo gerado aqui, como o JSON-LD)
//   {{#se caminho}} ... {{senao}} ... {{/se}}
//   {{#cada caminho}} ... {{/cada}}   dentro: {{.}}, {{@numero}}, {{@indice}}, {{@ultimo}}
//   {{> nome}}             inclui src/parciais/nome.html
//   {{! comentário }}      não vai para a saída
// Variável inexistente interrompe a geração (evita erro de digitação silencioso).
// ---------------------------------------------------------------------------

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escaparHtml = (v) => String(v).replace(/[&<>"']/g, (c) => ESCAPES[c]);

export function compilar(fonte, origem = 'modelo') {
  const raiz = { filhos: [] };
  const pilha = [raiz];
  const marca = /\{\{(\{)?\s*([\s\S]*?)\s*\}\}(\})?/g;
  let ultimo = 0;
  let m;
  const atual = () => pilha[pilha.length - 1];
  const destino = () => {
    const no = atual();
    return no.tipo === 'se' && no.noSenao ? no.nao : no.filhos;
  };
  while ((m = marca.exec(fonte))) {
    if (m.index > ultimo) destino().push({ tipo: 'texto', valor: fonte.slice(ultimo, m.index) });
    ultimo = marca.lastIndex;
    const cru = Boolean(m[1]);
    if (cru !== Boolean(m[3])) throw new Error(`${origem}: chaves desbalanceadas em "${m[0]}"`);
    const corpo = m[2];
    if (corpo.startsWith('!')) continue;
    if (corpo.startsWith('#se ')) {
      const no = { tipo: 'se', caminho: corpo.slice(4).trim(), filhos: [], nao: [], noSenao: false };
      destino().push(no);
      pilha.push(no);
    } else if (corpo.startsWith('#cada ')) {
      const no = { tipo: 'cada', caminho: corpo.slice(6).trim(), filhos: [] };
      destino().push(no);
      pilha.push(no);
    } else if (corpo === 'senao') {
      if (atual().tipo !== 'se') throw new Error(`${origem}: {{senao}} fora de {{#se}}`);
      atual().noSenao = true;
    } else if (corpo === '/se' || corpo === '/cada') {
      const esperado = corpo.slice(1);
      if (atual().tipo !== esperado) throw new Error(`${origem}: {{${corpo}}} sem abertura correspondente`);
      pilha.pop();
    } else if (corpo.startsWith('>')) {
      destino().push({ tipo: 'parcial', nome: corpo.slice(1).trim() });
    } else {
      destino().push({ tipo: 'var', caminho: corpo, cru });
    }
  }
  if (pilha.length !== 1) throw new Error(`${origem}: bloco {{#${atual().tipo}}} não foi fechado`);
  if (ultimo < fonte.length) raiz.filhos.push({ tipo: 'texto', valor: fonte.slice(ultimo) });
  return raiz.filhos;
}

function resolver(caminho, escopos, origem) {
  if (caminho === '.' || caminho.startsWith('@')) {
    for (let i = escopos.length - 1; i >= 0; i--) {
      if (escopos[i] && Object.prototype.hasOwnProperty.call(escopos[i], caminho)) return escopos[i][caminho];
    }
    throw new Error(`${origem}: "${caminho}" usado fora de {{#cada}}`);
  }
  const partes = caminho.split('.');
  for (let i = escopos.length - 1; i >= 0; i--) {
    const escopo = escopos[i];
    if (escopo && typeof escopo === 'object' && Object.prototype.hasOwnProperty.call(escopo, partes[0])) {
      let valor = escopo[partes[0]];
      for (const parte of partes.slice(1)) {
        if (valor == null || !Object.prototype.hasOwnProperty.call(Object(valor), parte)) {
          throw new Error(`${origem}: variável inexistente "${caminho}"`);
        }
        valor = valor[parte];
      }
      return valor;
    }
  }
  throw new Error(`${origem}: variável inexistente "${caminho}"`);
}

const verdadeiro = (v) => (Array.isArray(v) ? v.length > 0 : Boolean(v));

export function renderizar(nos, escopos, ctx, profundidade = 0) {
  if (profundidade > 20) throw new Error('Parciais aninhadas demais (laço?)');
  let saida = '';
  for (const no of nos) {
    if (no.tipo === 'texto') saida += no.valor;
    else if (no.tipo === 'var') {
      const v = resolver(no.caminho, escopos, ctx.origem);
      if (v == null || typeof v === 'object') throw new Error(`${ctx.origem}: "${no.caminho}" não é texto`);
      saida += no.cru ? String(v) : escaparHtml(v);
    } else if (no.tipo === 'se') {
      const v = resolver(no.caminho, escopos, ctx.origem);
      saida += renderizar(verdadeiro(v) ? no.filhos : no.nao, escopos, ctx, profundidade);
    } else if (no.tipo === 'cada') {
      const lista = resolver(no.caminho, escopos, ctx.origem);
      if (!Array.isArray(lista)) throw new Error(`${ctx.origem}: "${no.caminho}" não é lista`);
      lista.forEach((item, i) => {
        const meta = { '.': item, '@indice': i, '@numero': i + 1, '@ultimo': i === lista.length - 1 };
        const escopo = item && typeof item === 'object' && !Array.isArray(item) ? { ...item, ...meta } : meta;
        saida += renderizar(no.filhos, [...escopos, escopo], ctx, profundidade);
      });
    } else if (no.tipo === 'parcial') {
      saida += renderizar(ctx.parcial(no.nome), escopos, { ...ctx, origem: `parcial ${no.nome}` }, profundidade + 1);
    }
  }
  return saida;
}

// ---------------------------------------------------------------------------
// Dados da página
// ---------------------------------------------------------------------------

export const linkWhatsApp = (numero, mensagem) => `https://wa.me/${numero}?text=${encodeURIComponent(mensagem)}`;

export function formatarTelefone(numero) {
  // 55 + DDD (2) + número (8 ou 9 dígitos) -> (81) 99123-9087
  const local = numero.slice(2);
  const ddd = local.slice(0, 2);
  const resto = local.slice(2);
  const corte = resto.length - 4;
  return `(${ddd}) ${resto.slice(0, corte)}-${resto.slice(corte)}`;
}

function dataPorExtenso(iso) {
  const meses = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const [a, m, d] = iso.split('-').map(Number);
  return `${d === 1 ? '1º' : d} de ${meses[m - 1]} de ${a}`;
}

export function validarConfig(config) {
  const erros = [];
  const exigir = (campo) => {
    if (typeof config[campo] !== 'string' || !config[campo].trim()) erros.push(`config.${campo} está vazio`);
  };
  ['nome', 'nome_completo', 'slogan', 'descritivo', 'url_site', 'whatsapp', 'data_atualizacao'].forEach(exigir);
  if (config.whatsapp && !/^55\d{10,11}$/.test(config.whatsapp)) erros.push('config.whatsapp deve ter só números: 55 + DDD + número');
  if (config.url_site && !/^https:\/\/[^/\s]+$/.test(config.url_site)) erros.push('config.url_site deve começar com https:// e não terminar com /');
  for (const origem of ['topo', 'impacto', 'fluxogramas', 'final', 'fixo', 'formulario']) {
    if (!config.mensagens?.[origem]?.trim()) erros.push(`config.mensagens.${origem} está vazia`);
  }
  for (const chave of ['{nome}', '{empresa}', '{necessidade}']) {
    if (config.mensagens?.formulario && !config.mensagens.formulario.includes(chave)) erros.push(`config.mensagens.formulario precisa conter ${chave}`);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(config.data_atualizacao || '')) erros.push('config.data_atualizacao deve ser AAAA-MM-DD');
  if (!Array.isArray(config.logos)) erros.push('config.logos deve ser uma lista');
  else config.logos.forEach((l, i) => {
    const onde = `config.logos[${i}]`;
    if (!l || typeof l !== 'object') return erros.push(`${onde} deve ser um objeto`);
    if (typeof l.nome !== 'string' || !l.nome.trim()) erros.push(`${onde}.nome está vazio`);
    if (!/^img\/clientes\/[a-z0-9-]+\.(webp|png|svg)$/.test(l.arquivo || '')) erros.push(`${onde}.arquivo deve ser img/clientes/nome.webp (ou .png/.svg)`);
    for (const medida of ['largura', 'altura', 'altura_exibicao']) {
      if (!Number.isInteger(l[medida]) || l[medida] <= 0) erros.push(`${onde}.${medida} deve ser um número inteiro maior que zero`);
    }
    if (l.alt !== undefined && (typeof l.alt !== 'string' || !l.alt.trim())) erros.push(`${onde}.alt, quando existe, não pode ficar vazio`);
  });
  const foto = config.sobre?.foto;
  if (foto !== undefined && foto !== '' && !/^(?!\/)[a-z0-9._\/-]+\.(webp|jpg|jpeg|png|avif)$/i.test(foto)) erros.push('config.sobre.foto deve ser um caminho dentro da pasta do site, como img/foto-rafael.webp (ou vazio)');
  if (typeof config.indexar !== 'boolean') erros.push('config.indexar deve ser true ou false, sem aspas');
  if (erros.length) throw new Error('Configuração inválida:\n- ' + erros.join('\n- '));
}

const hashCurto = (texto) => createHash('sha256').update(texto).digest('hex').slice(0, 8);

// Faixa de logos: espaço entre logos (px, igual ao padding-right de .logos__item no CSS)
// e largura de tela que cada metade da trilha precisa cobrir para não abrir lacuna.
export const ESPACO_LOGOS = 64;
const TELA_MAXIMA = 2560;
const REPETICOES_MINIMAS = 3;

// Monta a trilha: a primeira sequência (lida por leitores de tela) e as cópias (escondidas).
// A trilha tem duas metades iguais, cada uma com `repeticoes` conjuntos; o CSS anima de 0 a -50%.
export function montarFaixa(logos) {
  const primeira = logos.map((l) => ({
    nome: l.nome,
    arquivo: l.arquivo,
    alt: l.alt || `Logotipo da ${l.nome}`,
    altura_exibicao: l.altura_exibicao,
    largura_exibicao: Math.round((l.largura * l.altura_exibicao) / l.altura),
  }));
  const larguraConjunto = primeira.reduce((soma, l) => soma + l.largura_exibicao + ESPACO_LOGOS, 0);
  const repeticoes = larguraConjunto > 0 ? Math.max(REPETICOES_MINIMAS, Math.ceil(TELA_MAXIMA / larguraConjunto)) : 0;
  const copias = Array.from({ length: Math.max(0, repeticoes * 2 - 1) }, () => primeira).flat();
  return { primeira, copias, repeticoes, largura_metade: larguraConjunto * repeticoes };
}

// Título do topo com as palavras de destaque (textos.topo.titulo_destaques) dentro de <span class="destaque">.
// O texto não muda (o span é só estilo, sem texto gerado por CSS), então leitores de tela leem a frase inteira.
// Cada destaque precisa aparecer exatamente uma vez no título, senão a geração para.
export function marcarDestaques(titulo, destaques = []) {
  let html = escaparHtml(titulo);
  for (const d of destaques) {
    const alvo = escaparHtml(d);
    const partes = html.split(alvo);
    if (partes.length !== 2) throw new Error(`textos.topo.titulo_destaques: "${d}" deve aparecer exatamente uma vez no título`);
    html = `${partes[0]}<span class="destaque">${alvo}</span>${partes[1]}`;
  }
  return html;
}

// Foto "…-800.webp" ganha a variante "…-480.webp" no srcset; outros nomes saem sem srcset.
const variante480 = (foto) => (/-800\.(\w+)$/.test(foto || '') ? foto.replace(/-800\.(\w+)$/, '-480.$1') : '');
const srcsetFoto = (foto) => (variante480(foto) ? `/${variante480(foto)} 480w, /${foto} 800w` : '');

// Negrito do texto aprovado: **trecho** vira <strong>trecho</strong>, depois do escape (nada do texto vira HTML).
// Asterisco duplo sem par interrompe a geração.
export function negrito(texto) {
  const html = escaparHtml(texto).replace(/\*\*([^*]+?)\*\*/g, '<strong>$1</strong>');
  if (html.includes('**')) throw new Error(`negrito sem par em: "${texto}"`);
  return html;
}

// th: espelho de textos.json com cada texto já em HTML seguro (escape + negrito). Usado com {{{ }}} nos modelos.
export function textosHtml(valor) {
  if (typeof valor === 'string') return negrito(valor);
  if (Array.isArray(valor)) return valor.map(textosHtml);
  if (valor && typeof valor === 'object') return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, textosHtml(v)]));
  return valor;
}

export function validarCitacao(c) {
  if (!/^https:\/\/[^\s"<>]+$/.test(c?.url || '')) throw new Error('textos.impacto.citacao.url deve ser um endereço https');
  if (String(c.trecho).trim().split(/\s+/).length > 20) throw new Error('textos.impacto.citacao.trecho passa de 20 palavras');
}

export function montarDados(config, textos, versoes = {}) {
  validarConfig(config);
  const avisos = [];
  // A autorização de cada empresa é registrada em config.json (autorizado: true); sem ela, o logo não entra.
  const logosAutorizados = config.logos.filter((l) => l.autorizado === true);
  if (config.logos.length !== logosAutorizados.length) avisos.push('Há logos sem autorização (autorizado: true): ficaram de fora.');
  const mostrarLogos = Boolean(config.mostrar_logos) && logosAutorizados.length > 0;
  if (config.mostrar_logos && !mostrarLogos) avisos.push('mostrar_logos está ligado, mas não há logo autorizado: a faixa continua oculta.');
  const mostrarSobre = Boolean(config.mostrar_sobre) && textos.sobre.paragrafos.length > 0;
  if (config.mostrar_sobre && !mostrarSobre) avisos.push('mostrar_sobre está ligado, mas a bio (textos.sobre.paragrafos) está vazia: a seção continua oculta.');

  const url = config.url_site;
  const telefoneE164 = `+${config.whatsapp}`;
  const jsonld = {
    '@context': 'https://schema.org',
    '@type': 'ProfessionalService',
    name: config.nome_completo,
    slogan: config.slogan,
    description: config.descritivo,
    url: `${url}/`,
    image: `${url}/og.png`,
    telephone: telefoneE164,
    address: { '@type': 'PostalAddress', addressLocality: config.cidade, addressRegion: config.uf, addressCountry: 'BR' },
    inLanguage: config.idioma,
  };
  if (config.email) jsonld.email = config.email;
  if (config.razao_social) jsonld.legalName = config.razao_social;
  if (config.cnpj) jsonld.taxID = config.cnpj;

  const leitor = textos.impacto.leitor;
  if (!['resumo', 'integra'].includes(leitor?.modo)) throw new Error('textos.impacto.leitor.modo deve ser "resumo" ou "integra"');
  const integra = leitor.modo === 'integra';

  return {
    dados: {
      site: config,
      t: textos,
      th: textosHtml(textos),
      leitor_integra: integra,
      leitor_botao: integra ? leitor.botao_integra : leitor.botao_resumo,
      wa: {
        topo: linkWhatsApp(config.whatsapp, config.mensagens.topo),
        impacto: linkWhatsApp(config.whatsapp, config.mensagens.impacto),
        fluxogramas: linkWhatsApp(config.whatsapp, config.mensagens.fluxogramas),
        final: linkWhatsApp(config.whatsapp, config.mensagens.final),
        fixo: linkWhatsApp(config.whatsapp, config.mensagens.fixo),
      },
      titulo_topo_html: marcarDestaques(textos.topo.titulo, textos.topo.titulo_destaques),
      telefone_exibicao: formatarTelefone(config.whatsapp),
      url_base: url,
      ano: config.data_atualizacao.slice(0, 4),
      data_extenso: dataPorExtenso(config.data_atualizacao),
      mostrar_logos: mostrarLogos,
      faixa: montarFaixa(logosAutorizados),
      mostrar_sobre: mostrarSobre,
      tem_foto_sobre: Boolean(config.sobre?.foto),
      foto_srcset: srcsetFoto(config.sobre?.foto),
      jsonld: JSON.stringify(jsonld).replace(/</g, '\\u003c'),
      v: versoes,
    },
    avisos,
  };
}

// ---------------------------------------------------------------------------
// Geração
// ---------------------------------------------------------------------------

const PAGINAS = [
  { saida: 'index.html', modelo: 'paginas/index.html', caminho: '/', indexar: true, prefixo: '' },
  { saida: 'privacidade.html', modelo: 'paginas/privacidade.html', caminho: '/privacidade', indexar: true, prefixo: '/' },
  { saida: '404.html', modelo: 'paginas/404.html', caminho: '/404', indexar: false, prefixo: '/' },
];
const OUTROS = [
  { saida: 'sitemap.xml', modelo: 'sitemap.xml' },
  { saida: 'robots.txt', modelo: 'robots.txt' },
];

export function gerarSite({ raiz = RAIZ, config, textos } = {}) {
  const ler = (rel) => readFileSync(join(raiz, rel), 'utf8');
  config ??= JSON.parse(ler('config.json'));
  textos ??= JSON.parse(ler('src/textos.json'));

  const versoes = {};
  for (const arq of ['css/marca.css', 'css/estilo.css', 'js/formulario.js', 'js/faixa.js', 'js/desenho-topo.js', 'js/fluxo.js', 'js/linha-tempo.js', 'js/painel.js', 'js/leitor.js', 'js/barra-fixa.js']) {
    const nome = arq.split('/')[1].replace(/\.\w+$/, '');
    versoes[nome] = existsSync(join(raiz, arq)) ? hashCurto(ler(arq)) : '0';
  }

  const { dados, avisos } = montarDados(config, textos, versoes);
  validarCitacao(textos.impacto.citacao);
  // Modo íntegra: a CSP do site precisa liberar o quadro da ABES (frame-src); sem isso, o navegador bloqueia.
  if (dados.leitor_integra) {
    const origem = new URL(textos.impacto.citacao.url).origin;
    const cabecalhos = existsSync(join(raiz, '_headers')) ? ler('_headers') : '';
    const csp = cabecalhos.split(/\r?\n/).find((l) => /Content-Security-Policy:/.test(l)) || '';
    const frameSrc = csp.split(';').map((d) => d.trim()).find((d) => d.startsWith('frame-src ')) || '';
    if (!frameSrc.split(/\s+/).includes(origem)) {
      throw new Error(`leitor no modo integra: inclua "frame-src ${origem}" na Content-Security-Policy de _headers`);
    }
  }
  for (const arq of [config.sobre?.foto, variante480(config.sobre?.foto)]) {
    if (arq && !existsSync(join(raiz, arq))) throw new Error(`config.sobre.foto aponta para ${arq}, mas o arquivo não existe em site/.`);
  }
  const cacheParciais = new Map();
  const parcial = (nome) => {
    if (!/^[a-z0-9-]+$/.test(nome)) throw new Error(`Nome de parcial inválido: ${nome}`);
    if (!cacheParciais.has(nome)) cacheParciais.set(nome, compilar(ler(`src/parciais/${nome}.html`), `parcial ${nome}`));
    return cacheParciais.get(nome);
  };

  const arquivos = {};
  for (const p of PAGINAS) {
    const t = textos;
    const titulos = {
      'index.html': t.titulo_pagina,
      'privacidade.html': `${t.privacidade.titulo} | ${config.nome_completo}`,
      '404.html': `${t.pagina_404.titulo} | ${config.nome_completo}`,
    };
    const pagina = {
      titulo: titulos[p.saida],
      descricao: p.saida === 'privacidade.html' ? t.privacidade.descricao : config.descritivo,
      url: `${config.url_site}${p.caminho}`,
      indexar: config.indexar && p.indexar,
      inicial: p.saida === 'index.html',
      prefixo: p.prefixo,
    };
    const nos = compilar(ler(`src/${p.modelo}`), p.modelo);
    arquivos[p.saida] = renderizar(nos, [dados, { pagina }], { origem: p.modelo, parcial });
  }
  for (const o of OUTROS) {
    arquivos[o.saida] = renderizar(compilar(ler(`src/${o.modelo}`), o.modelo), [dados], { origem: o.modelo, parcial });
  }

  for (const [nome, conteudo] of Object.entries(arquivos)) {
    if (/\{\{|\}\}/.test(conteudo)) throw new Error(`${nome}: sobrou marcação de modelo na saída`);
    if (/\*\*[^*\s]/.test(conteudo.replace(/<script\b[\s\S]*?<\/script>/g, ''))) throw new Error(`${nome}: asterisco de negrito na saída (use th com {{{ }}} no modelo)`);
    if (/(?<![\p{L}])a definir|lorem ipsum/iu.test(conteudo) || /\bTODO\b|PENDENTE/.test(conteudo)) throw new Error(`${nome}: texto provisório visível na saída`);
  }
  if (!existsSync(join(raiz, 'og.png'))) avisos.push('og.png não existe: gere com node scripts/gerar-og.mjs');
  return { arquivos, avisos };
}

function principal() {
  const checar = process.argv.includes('--checar');
  const { arquivos, avisos } = gerarSite();
  let desatualizados = 0;
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    const caminho = join(RAIZ, nome);
    const atual = existsSync(caminho) ? readFileSync(caminho, 'utf8') : null;
    if (atual === conteudo) {
      console.log(`  igual       ${nome}`);
      continue;
    }
    if (checar) {
      desatualizados++;
      console.log(`  DESATUALIZADO ${nome}`);
    } else {
      writeFileSync(caminho, conteudo, 'utf8');
      console.log(`  gravado     ${nome} (${Buffer.byteLength(conteudo)} bytes)`);
    }
  }
  for (const a of avisos) console.warn(`  aviso: ${a}`);
  if (checar && desatualizados) {
    console.error('Rode node scripts/gerar.mjs e faça o commit dos arquivos gerados.');
    process.exit(1);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    principal();
  } catch (erro) {
    console.error(`Erro: ${erro.message}`);
    process.exit(1);
  }
}
