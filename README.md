# Panorama SES

Mashup do app **SES** (Qlik Cloud) com dados do Sistema de Estatísticas da SUSEP. Cada aba é uma pasta
publicada do app, renderizada ao vivo com [qlik-embed](https://qlik.dev/embed/qlik-embed/).

- **Acesso:** cada visitante entra com a própria conta do Qlik Cloud (OAuth2, client do tipo Single-page app)
  e vê apenas o que já pode ver no tenant. É preciso ser membro do space do app.
- **Aba Pergunte:** perguntas abertas em linguagem natural (`ask.js`). Usa o endpoint do Insight Advisor
  `POST /api/v1/questions/actions/ask`, o mesmo que o Qlik CLI chama com
  `qlik raw post v1/questions/actions/ask --body '{"text":"...","app":{"id":"..."}}'`. A chamada sai do
  navegador com o token OAuth do visitante, e cada resposta mostra o comando Qlik CLI equivalente.
- **Configuração:** `config.js` (tenant, app e Client ID). `views.js` lista as pastas e objetos.
- **Teste local:** `python3 -m http.server 8765 --bind 127.0.0.1` e abra http://localhost:8765
  (a origem e a redirect URL de localhost precisam estar no OAuth client).
