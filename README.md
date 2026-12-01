# Landing page — Alinha (nome provisório)

Página de divulgação de uma consultoria em gestão de processos. O objetivo da página é levar o visitante ao WhatsApp.

Site estático: HTML, CSS e JavaScript simples, sem frameworks, sem dependências, sem CDN e sem fontes externas. Publicado no Cloudflare Pages **sem comando de build**: o diretório de saída é a raiz deste repositório, e as páginas geradas já ficam commitadas.

## Estrutura

| Caminho | Para que serve |
| --- | --- |
| `config.json` | Nome, slogan, descrição, endereço do site, WhatsApp, mensagens dos botões, dados do rodapé e chaves para mostrar logos e "Sobre mim" |
| `src/textos.json` | Todos os textos da página |
| `src/paginas/`, `src/parciais/` | Modelos HTML (`{{variável}}`, `{{#se}}`, `{{#cada}}`, `{{> parcial}}`) |
| `css/marca.css` | **Único lugar** com cores e fontes (identidade visual) |
| `css/estilo.css` | Layout e componentes, sempre usando as variáveis de `marca.css` |
| `js/formulario.js` | Monta a mensagem do formulário e abre o WhatsApp. Não guarda nem envia nada |
| `_headers` | Cabeçalhos de segurança do Cloudflare Pages (CSP sem scripts inline) |
| `index.html`, `privacidade.html`, `404.html`, `sitemap.xml`, `robots.txt` | **Gerados**: não edite à mão |
| `og.png` | Imagem de compartilhamento (1200×630), gerada por `scripts/gerar-og.mjs` |
| `scripts/` | Gerador, testes, servidor local e verificações |

## Como alterar

Requisito: Node.js 18 ou superior (nada para instalar com npm).

```powershell
node scripts/gerar.mjs              # regenera as páginas depois de mudar config.json, textos ou modelos
node --test scripts/gerar.test.mjs  # testes (links do WhatsApp, seções ocultas, escape de HTML etc.)
node scripts/contraste.mjs          # confere o contraste AA das cores de marca.css
node scripts/gerar-og.mjs           # refaz og.png (usa o Chrome ou o Edge do computador)
node scripts/servir.mjs 8080        # abre o site em http://127.0.0.1:8080, com os cabeçalhos do _headers
node scripts/verificar-navegador.mjs http://127.0.0.1:8080 capturas  # capturas e testes no navegador (com o servidor ligado)
```

Antes de cada commit: `node scripts/gerar.mjs` e `node --test scripts/gerar.test.mjs`. O teste falha se as páginas gravadas estiverem desatualizadas.

### Ligar seções ocultas

- **Faixa de logos**: em `config.json`, preencha `logos` (cada item com `nome`, `arquivo` e `"autorizado_por_escrito": true`), coloque os arquivos em `img/logos/` e mude `mostrar_logos` para `true`. Logo sem autorização por escrito não entra.
- **Sobre mim**: escreva a bio em `src/textos.json` (`sobre.paragrafos`), coloque a foto em `img/` e indique o caminho em `foto_sobre`, depois mude `mostrar_sobre` para `true`.
- **Rodapé**: `razao_social`, `cnpj` e `email` só aparecem quando preenchidos.

### Trocar o nome e a identidade

1. `config.json`: `nome`, `nome_completo`, `slogan`, `descritivo` e `url_site`.
2. `css/marca.css`: cores e fontes. Depois rode `node scripts/contraste.mjs`.
3. Cores fora do CSS (não leem variáveis): `favicon.svg` e `theme-color` em `src/parciais/cabeca.html`.
4. `node scripts/gerar-og.mjs` e `node scripts/gerar.mjs`.

## Privacidade e segurança

- Sem cookies próprios, sem coleta de dados e sem back-end. Medição pelo Cloudflare Web Analytics, que não usa cookies.
- Este repositório é público: nunca coloque aqui chaves, contratos ou dados de clientes.
- O texto de `privacidade.html` é uma redação-base e passa por revisão de advogado antes do uso.
