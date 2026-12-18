# Panorama SES

Mashup do app **SES** (Qlik Cloud) com dados do Sistema de Estatísticas da SUSEP. Cada aba é uma pasta
publicada do app, renderizada ao vivo com [qlik-embed](https://qlik.dev/embed/qlik-embed/).

- **Acesso:** cada visitante entra com a própria conta do Qlik Cloud (OAuth2, client do tipo Single-page app)
  e vê apenas o que já pode ver no tenant. É preciso ser membro do space do app.
- **Aba Pergunte**, dois modos. Os dois usam as mesmas expressões dos KPIs do painel (variáveis `*_YTD`
  do app), então os números batem com as outras abas:
  - **Monte a consulta** (`consulta.js`, sem IA): o visitante escolhe indicador, quebra, ano, mês e filtro;
    o site cria um hypercube de sessão no Engine com o login dele. As consultas rodam num estado
    alternativo, então os filtros das outras abas não interferem.
  - **Pergunta livre** (`assistente.js` + `worker/`): o Claude (Opus 5.5) decide quais consultas fazer, o
    navegador as executa no Engine com o login do visitante e devolve os resultados agregados ao Claude, que
    escreve a resposta. A chave da Anthropic fica num Cloudflare Worker, que só atende quem tem um token
    válido do tenant Qlik e só aceita chamadas deste site.
- **Catálogo de indicadores:** `catalog.js` e `worker/prompt.json` são gerados por
  `worker/gerar_catalogo.py` a partir das variáveis do app. Rode de novo se as variáveis mudarem e
  republique o Worker.
- **Publicar o Worker:** ponha `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` e `ANTHROPIC_API_KEY` no `.env`
  do projeto e rode `.venv/bin/python ses-mashup/worker/deploy_worker.py`. Copie o endereço impresso para
  `assistantUrl` em `config.js`. Com `assistantUrl` vazio, só o modo guiado aparece funcionando.
- **Configuração:** `config.js` (tenant, app, Client ID e endereço do Worker). `views.js` lista as pastas e objetos.
- **Teste local:** `python3 -m http.server 8765 --bind 127.0.0.1` e abra http://localhost:8765
  (a origem e a redirect URL de localhost precisam estar no OAuth client).
