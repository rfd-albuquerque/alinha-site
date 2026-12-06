# Landing page — Alinha Processos e Sistemas

Página de divulgação de uma consultoria em gestão de processos. O objetivo da página é levar o visitante ao WhatsApp.

Site estático: HTML, CSS e JavaScript simples, sem frameworks, sem dependências, sem CDN e sem requisições externas (a fonte fica no próprio site). Publicado no Cloudflare Pages **sem comando de build**: o diretório de saída é a raiz deste repositório, e as páginas geradas já ficam commitadas.

## Estrutura

| Caminho | Para que serve |
| --- | --- |
| `config.json` | Nome, slogan, descrição, endereço do site, chave `indexar`, WhatsApp, mensagens dos botões, dados do rodapé e chaves para mostrar logos e "Sobre mim" |
| `src/textos.json` | Todos os textos da página |
| `src/paginas/`, `src/parciais/` | Modelos HTML (`{{variável}}`, `{{#se}}`, `{{#cada}}`, `{{> parcial}}`) |
| `css/marca.css` | **Único lugar** do CSS com cores e fontes (identidade visual) |
| `css/estilo.css` | Layout e componentes, sempre usando as variáveis de `marca.css` |
| `js/formulario.js` | Monta a mensagem do formulário e abre o WhatsApp. Não guarda nem envia nada |
| `js/faixa.js` | Botão Pausar/Retomar da faixa de logos (a animação é só CSS) |
| `js/desenho-topo.js` | Liga o ciclo do desenho do topo e o pausa (botão, fora da tela, aba oculta). Sem ele, ou com menos movimento, o desenho fica parado no estado final |
| `js/linha-tempo.js` | Liga a linha do método ("Como conduzo o trabalho") à rolagem. Em navegadores com `animation-timeline` o trabalho é do CSS; nos outros usa IntersectionObserver |
| `js/painel.js` | Painel do projeto na seção Método: move um cartão por vez no quadro (menos de 5 s), uma vez, ao entrar na tela. Sem ele, ou com menos movimento, o quadro fica no estado final |
| `js/leitor.js` | Leitor da matéria da ABES num diálogo sobre a página: abre pelo botão do cartão, fecha por "Fechar" ou Esc, devolve o foco e a posição da página |
| `img/clientes/` | Logos de clientes autorizados, gerados fora deste repositório |
| `fontes/` | Montserrat (400 a 700, WOFF) e a licença SIL OFL 1.1 |
| `img/whatsapp.svg` | Glifo oficial do WhatsApp (Meta, Brand Resource Center, versão digital RGB branca), sem alteração. Não redesenhe nem gire |
| `img/marca/` | Logo horizontal (fundo claro e escuro), `fundo-bpmn*.svg` (quatro máscaras dos fundos BPMN, geradas por `scripts/gerar-fundos.mjs`) e `padrao-bpmn.svg` (padrão antigo, sem uso no CSS) |
| `favicon.svg`, `favicon-32.png`, `apple-touch-icon.png` | Ícones da aba e da tela inicial |
| `_headers` | Cabeçalhos de segurança do Cloudflare Pages (CSP sem scripts inline) e cache da fonte |
| `index.html`, `privacidade.html`, `404.html`, `sitemap.xml`, `robots.txt` | **Gerados**: não edite à mão |
| `og.png` | Imagem de compartilhamento (1200×630). É a arte aprovada da marca; `scripts/gerar-og.mjs` gera uma versão quase igual a partir de `src/og.html` |
| `scripts/` | Gerador, testes, servidor local e verificações |

## Como alterar

Requisito: Node.js 18 ou superior (nada para instalar com npm).

```powershell
node scripts/gerar.mjs              # regenera as páginas depois de mudar config.json, textos ou modelos
node --test scripts/gerar.test.mjs scripts/animacoes.test.mjs  # testes (links do WhatsApp, seções ocultas, escape de HTML, animações etc.)
node scripts/conferir-texto.mjs     # confere se o texto revisado (../conteudo/Alinha-Texto-Revisado-do-Site.md) está literal em index.html, com os negritos
node scripts/contraste.mjs          # confere o contraste AA das cores de marca.css
node scripts/gerar-og.mjs           # SOBRESCREVE og.png (usa o Chrome ou o Edge do computador); confira antes de commitar
node scripts/servir.mjs 8080        # abre o site em http://127.0.0.1:8080, com os cabeçalhos do _headers e compressão (como o Cloudflare)
node scripts/verificar-navegador.mjs http://127.0.0.1:8080 capturas  # capturas e testes no navegador (com o servidor ligado)
node scripts/verificar-animacoes.mjs http://127.0.0.1:8080 capturas     # topo, linha do método e painel do projeto; seis larguras, teclado e menos movimento
node scripts/gerar-fundos.mjs       # regenera as máscaras dos fundos BPMN em img/marca/
```

Antes de cada commit: `node scripts/gerar.mjs` e `node --test scripts/gerar.test.mjs scripts/animacoes.test.mjs` (passe os arquivos; o Node 24 não aceita a pasta). O teste falha se as páginas gravadas estiverem desatualizadas.

### Leitor da matéria (modo resumo ou íntegra)

`src/textos.json` → `impacto.leitor.modo`:

- `"resumo"` (atual): o leitor mostra o aviso, a citação e o "Resumo da Alinha", tudo local, sem requisição externa. Motivo: a ABES responde com `X-Frame-Options: SAMEORIGIN` na matéria e no `/embed/` (conferido em 06/12/2026), e os navegadores recusam a página dentro de um quadro.
- `"integra"`: o leitor cria um iframe com `sandbox` (sem navegação da página principal nem abas novas) só ao ser aberto. O gerador recusa esse modo se o `_headers` não tiver `frame-src https://abes.org.br` na CSP. Só faz sentido se a ABES liberar a exibição em quadro.

### Liberar a indexação nos buscadores

`config.json` tem a chave `indexar`:

- `false` (pré-divulgação): todas as páginas saem com `noindex`, sem `canonical`; o `sitemap.xml` fica sem endereços e o `robots.txt` sem a linha `Sitemap` (a leitura continua permitida, para o buscador enxergar o `noindex`).
- `true` (atual, desde 05/12/2026): páginas indexáveis, com `canonical`, sitemap e linha `Sitemap`. A página 404 continua sempre fora.

A validação do aviso de privacidade pelo advogado continua pendente. Depois de mudar a chave: `node scripts/gerar.mjs`, testes e commit.

### Ligar seções ocultas

- **Faixa de logos** (ligada): a lista fica em `config.json` (`logos`), com `nome`, `arquivo` (em `img/clientes/`), `largura` e `altura` do arquivo, `altura_exibicao` e `"autorizado": true`; `alt` é opcional (padrão "Logotipo da <nome>"). Para incluir ou retirar uma empresa, edite só a lista e rode o gerador: ele calcula quantas cópias cobrem telas de até 2560 px. As versões do site saem de `conteudo/logos-clientes/preparar-logos.py`, no repositório privado (recorte, WebP sem perda, sem metadados). Logo sem autorização não entra; se uma empresa pedir a retirada, remova no mesmo dia. `mostrar_logos: false` esconde a faixa.
- **Sobre mim** (ligada): título e parágrafos em `src/textos.json` (`sobre`). A foto fica em `img/` em dois tamanhos WebP 4:5 (`-480` e `-800`, sem EXIF) e `sobre.foto` no `config.json` aponta para a de 800. Sem foto (vazio), a seção aparece só com texto; `mostrar_sobre` liga ou desliga a seção.
- **Rodapé**: `razao_social`, `cnpj` e `email` só aparecem quando preenchidos.

### Trocar o nome e a identidade

1. `config.json`: `nome`, `nome_completo`, `slogan`, `descritivo` e `url_site`.
2. `css/marca.css`: cores e fontes. Depois rode `node scripts/contraste.mjs`.
3. Cores que não leem as variáveis do CSS: `theme-color` em `src/parciais/cabeca.html` (um teste confere se é igual à cor do cabeçalho em `marca.css`), os SVGs (favicon, logos, padrão) e `src/og.html`.
4. A fonte fica em cache por um ano (`_headers`): se trocar o arquivo, **mude o nome dele** e atualize `css/marca.css` e o `preload` em `cabeca.html`.
5. `node scripts/gerar.mjs` e testes.

### Regras de marca que o código respeita

- Logo horizontal nunca abaixo de 52 px de altura (180 px de largura).
- Sol (`--cor-sol`) só sobre ameixa; em fundo claro, ouro queimado (`--cor-destaque`).
- Pontas retas em fios, barras, divisórias e traços de ícone. Cantos arredondados por tokens de `marca.css` (aprovado em 01/12/2026): 6 px botões pequenos, 8 px botões e campos, 12 px cartões, 14 px destaques, 16 px formulário; nada em cápsula. Formas BPMN não usam os tokens.
- Fundos BPMN em `mask-image` (no topo e nos pilares, ancorados no desenho, com furo em degradê), com cor e opacidade em `marca.css` (`--bpmn-*`); o contraste do texto sobre eles é conferido por `scripts/contraste.mjs`.
- Movimento: só com JavaScript e sem `prefers-reduced-motion: reduce`; qualquer animação com mais de 5 s tem botão de pausa; sem listener de rolagem.

## Privacidade e segurança

- Sem cookies próprios, sem coleta de dados e sem back-end. Medição pelo Cloudflare Web Analytics, que não usa cookies.
- Este repositório é público: nunca coloque aqui chaves, contratos ou dados de clientes.
- O aviso de `privacidade.html` é o da etapa 1 (site e atendimento humano), em `src/paginas/privacidade.html`. É uma minuta para revisão jurídica: não substitui assessoria de advogado.
- Células da tabela de fornecedores marcadas como "[a confirmar]" só mudam com confirmação em fonte oficial.

## Pendências (05/12/2026)

- **Aviso de privacidade:** validação definitiva pelo advogado; o site já está liberado para indexação.
- Rever os "[a confirmar]" da tabela de fornecedores e conferir se o número usa o WhatsApp Business.
- Citação da ABES e nome do veículo: revisão do advogado.
- **Logos de clientes:** guardar o registro da autorização **fora deste repositório**, que é público.
- Depois: depoimentos e cases reais, com autorização.
