// Cloudflare Worker do assistente do Panorama SES.
// Recebe { messages } do site, confere se o token do Qlik é válido no tenant, e chama a Messages API
// com o prompt de sistema e as ferramentas definidos aqui (o navegador não escolhe modelo, prompt nem ferramentas).
// As ferramentas rodam no navegador, no Engine do Qlik, com o login do visitante.
//
// Variáveis: ANTHROPIC_API_KEY (secret), QLIK_HOST, ALLOWED_ORIGINS (separadas por vírgula).
// O deploy_worker.py injeta o prompt gerado por gerar_catalogo.py no lugar de __PROMPT__.

const PROMPT = __PROMPT__;
const MODEL = "claude-opus-5-5";
const MAX_MENSAGENS = 80;
const MAX_BYTES = 600_000;
const LIMITE_POR_MINUTO = 20;

const tokensOk = new Map();   // sha256(token) -> { user, ate }
const uso = new Map();        // user -> [timestamps]

const json = (obj, status, cors) => new Response(JSON.stringify(obj), {
  status, headers: { "Content-Type": "application/json", ...cors },
});

async function sha256(t) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
}

async function usuarioQlik(token, env) {
  const k = await sha256(token);
  const c = tokensOk.get(k);
  if (c && c.ate > Date.now()) return c.user;
  const r = await fetch(`${env.QLIK_HOST}/api/v1/users/me`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) return null;
  const me = await r.json();
  const user = me.id || me.subject;
  tokensOk.set(k, { user, ate: Date.now() + 5 * 60_000 });
  if (tokensOk.size > 500) tokensOk.delete(tokensOk.keys().next().value);
  return user;
}

function dentroDoLimite(user) {
  const agora = Date.now();
  const l = (uso.get(user) || []).filter(t => agora - t < 60_000);
  if (l.length >= LIMITE_POR_MINUTO) { uso.set(user, l); return false; }
  l.push(agora); uso.set(user, l);
  return true;
}

function mensagensValidas(m) {
  if (!Array.isArray(m) || !m.length || m.length > MAX_MENSAGENS) return null;
  const limpas = [];
  for (const x of m) {
    if (!x || (x.role !== "user" && x.role !== "assistant") || !(typeof x.content === "string" || Array.isArray(x.content))) return null;
    limpas.push({ role: x.role, content: x.content });
  }
  return limpas[0].role === "user" && limpas[limpas.length - 1].role === "user" ? limpas : null;
}

export default {
  async fetch(req, env) {
    const origem = req.headers.get("Origin") || "";
    const permitidas = (env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
    const cors = permitidas.includes(origem) ? {
      "Access-Control-Allow-Origin": origem, "Vary": "Origin",
      "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Max-Age": "86400",
    } : {};
    if (req.method === "OPTIONS") return new Response(null, { status: cors["Access-Control-Allow-Origin"] ? 204 : 403, headers: cors });
    if (!cors["Access-Control-Allow-Origin"]) return json({ error: "Origem não permitida." }, 403, cors);
    if (req.method !== "POST") return json({ error: "Use POST." }, 405, cors);

    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Faça login no Qlik." }, 401, cors);
    let user;
    try { user = await usuarioQlik(token, env); } catch { return json({ error: "Não consegui validar o login no Qlik." }, 502, cors); }
    if (!user) return json({ error: "Login do Qlik inválido ou expirado." }, 401, cors);
    if (!dentroDoLimite(user)) return json({ error: "Muitas perguntas em pouco tempo." }, 429, cors);

    const corpo = await req.text();
    if (corpo.length > MAX_BYTES) return json({ error: "Conversa longa demais. Comece uma nova conversa." }, 413, cors);
    let messages;
    try { messages = mensagensValidas(JSON.parse(corpo).messages); } catch { messages = null; }
    if (!messages) return json({ error: "Pedido inválido." }, 400, cors);

    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
        "anthropic-beta": "server-side-fallback-2026-07-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 16000,
        system: PROMPT.system,
        tools: PROMPT.tools,
        messages,
        output_config: { effort: "medium" },
        cache_control: { type: "ephemeral" },
        fallbacks: "default",
        metadata: { user_id: (await sha256(user)).slice(0, 32) },
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      console.log("anthropic", r.status, JSON.stringify(j).slice(0, 500));
      const msg = r.status === 429 || r.status === 529 ? "O assistente está sobrecarregado. Tente de novo em instantes."
        : r.status === 400 ? "O assistente não aceitou a conversa. Comece uma nova conversa." : "Falha ao falar com o assistente.";
      return json({ error: msg }, r.status === 429 || r.status === 529 ? 429 : 502, cors);
    }
    return json({ content: j.content, stop_reason: j.stop_reason, usage: j.usage }, 200, cors);
  },
};
