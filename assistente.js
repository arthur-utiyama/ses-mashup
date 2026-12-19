// Assistente de perguntas livres: Claude decide as consultas, o navegador as executa no Engine do Qlik
// com o login do visitante (consulta.js) e devolve os resultados. A chave da Anthropic fica no Worker
// (worker/worker.js), que só aceita chamadas com um token válido do tenant Qlik.
import { auth } from "https://cdn.jsdelivr.net/npm/@qlik/api@2.35.0/+esm";
import { consultar, avaliar, buscarValores, grafico, fmt, ultimoPeriodo, nomeMes, esc } from "./consulta.js?v=4";

const C = window.SES_CONFIG;
const $ = id => document.getElementById(id);
const HOST = {
  host: C.host, authType: "oauth2", clientId: C.clientId,
  redirectUri: new URL("oauth-callback.html", location.href).href,
  accessTokenStorage: "session", autoRedirect: true,
};
const MAX_PASSOS = 14;

const SUGESTOES = [
  "Quais as 10 maiores seguradoras em prêmio direto excluindo VGBL neste ano, e quanto cresceram sobre o ano passado?",
  "Como evoluiu o índice combinado do mercado nos últimos 10 anos?",
  "Qual a sinistralidade de automóvel por entidade em 2025?",
  "Quais estados mais cresceram em prêmio direto este ano?",
  "Compare previdência, capitalização e resseguros no acumulado do ano.",
];

let messages = [];      // histórico no formato da Messages API (conteúdo do assistente guardado sem alterações)
let resultados = {};    // query_id -> resultado de consultar_dados
let seq = 0, ocupado = false;

// ---------- ferramentas executadas no navegador ----------
const enxuto = r => ({
  columns: [...r.dims, ...r.meas.map(m => `${m.label} (${m.unit})`)],
  rows: r.rows.map(x => [...x.d, ...x.v.map((v, i) => v === null ? null : { value: v, formatted: fmt(v, r.meas[i].unit) })]),
  total_rows: r.total,
});

async function executarFerramenta(nome, input, graficos, progresso) {
  if (nome === "consultar_dados") {
    progresso(`Consultando ${input.measures.map(m => m.label).join(", ")}${input.dimensions.length ? " por " + input.dimensions.join(", ") : ""}`);
    const r = await consultar(input);
    const id = "q" + (++seq);
    resultados[id] = r;
    return { query_id: id, ...enxuto(r) };
  }
  if (nome === "avaliar_expressao") {
    progresso("Calculando um valor");
    return await avaliar(input.expression);
  }
  if (nome === "buscar_valores") {
    progresso(`Procurando “${input.search}” em ${input.field}`);
    const v = await buscarValores(input.field, input.search);
    return { field: input.field, matches: v };
  }
  if (nome === "mostrar_grafico") {
    const r = resultados[input.query_id];
    if (!r) throw new Error("query_id desconhecido: " + input.query_id);
    graficos.push({ r, tipo: input.type, titulo: input.title });
    return { shown: true };
  }
  throw new Error("Ferramenta desconhecida: " + nome);
}

// ---------- chamada ao Worker ----------
async function chamarClaude() {
  const token = await auth.getAccessToken({ hostConfig: HOST });
  const r = await fetch(C.assistantUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify({ messages }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || `Erro ${r.status}`), { status: r.status });
  return j;
}

// Markdown mínimo e seguro: parágrafos, listas, negrito.
const md = t => {
  const blocos = String(t).trim().split(/\n{2,}/);
  return blocos.map(b => {
    const linhas = b.split("\n");
    const neg = s => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*\w])\*(?!\s)([^*]+?)\*(?!\w)/g, "$1<em>$2</em>");
    if (linhas.length >= 2 && linhas.every(l => /^\s*\|.*\|\s*$/.test(l)) && /^\s*\|[\s:|-]+\|\s*$/.test(linhas[1])) {
      const cel = l => l.trim().replace(/^\||\|$/g, "").split("|").map(c => neg(c.trim()));
      const num = c => /^[-+R$\s\d.,%bimlp]+$/.test(c) && /\d/.test(c);
      return `<div class="scroll"><table><thead><tr>${cel(linhas[0]).map(c => `<th>${c}</th>`).join("")}</tr></thead><tbody>${linhas.slice(2).map(l => `<tr>${cel(l).map(c => `<td${num(c) ? ' class="n"' : ""}>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    }
    if (linhas.every(l => /^\s*([-*•]|\d+\.)\s+/.test(l))) return `<ul>${linhas.map(l => `<li>${neg(l.replace(/^\s*([-*•]|\d+\.)\s+/, ""))}</li>`).join("")}</ul>`;
    return `<p>${linhas.map(neg).join("<br>")}</p>`;
  }).join("");
};

async function perguntar(q) {
  if (ocupado) return;
  ocupado = true; $("as-enviar").disabled = true;
  const card = document.createElement("article");
  card.className = "ans";
  card.innerHTML = `<p class="q">${esc(q)}</p><ol class="steps"></ol><p class="loading"><i></i>Pensando…</p>`;
  $("as-respostas").prepend(card);
  const passos = card.querySelector(".steps");
  const progresso = t => { const li = document.createElement("li"); li.textContent = t; passos.appendChild(li); };
  const graficos = [];
  const t0 = performance.now();

  const conteudo = [];
  if (!messages.length) {
    try {
      const p = await ultimoPeriodo();
      conteudo.push({ type: "text", text: `Contexto: o período mais recente com dados é ${nomeMes(p.mes)}/${p.ano} (Ano=${p.ano}, Mes=${p.mes}). Dados desde ${p.anoMin}.` });
    } catch { /* segue sem contexto */ }
  }
  conteudo.push({ type: "text", text: q });
  const tamanhoAntes = messages.length;
  messages.push({ role: "user", content: conteudo });

  try {
    let resp, passosFeitos = 0;
    while (true) {
      resp = await chamarClaude();
      messages.push({ role: "assistant", content: resp.content });
      if (resp.stop_reason !== "tool_use") break;
      if (++passosFeitos > MAX_PASSOS) throw new Error("A pergunta exigiu consultas demais. Tente dividi-la em partes.");
      const usos = resp.content.filter(b => b.type === "tool_use");
      const res = await Promise.all(usos.map(async u => {
        try {
          const out = await executarFerramenta(u.name, u.input, graficos, progresso);
          return { type: "tool_result", tool_use_id: u.id, content: JSON.stringify(out) };
        } catch (e) {
          return { type: "tool_result", tool_use_id: u.id, content: String(e.message || e), is_error: true };
        }
      }));
      messages.push({ role: "user", content: res });
    }
    const texto = resp.content.filter(b => b.type === "text").map(b => b.text).join("\n\n");
    let corpo;
    if (resp.stop_reason === "refusal") corpo = `<p class="err">O modelo não respondeu a esta pergunta. Tente reformulá-la.</p>`;
    else if (resp.stop_reason === "max_tokens") corpo = md(texto) + `<p class="err">A resposta foi cortada por ser longa demais.</p>`;
    else corpo = md(texto || "Sem resposta.");
    const seg = ((performance.now() - t0) / 1000).toFixed(0);
    card.querySelector(".loading").remove();
    passos.insertAdjacentHTML("afterend", `<div class="resp">${corpo}</div>` +
      graficos.map(g => `<div class="graf">${grafico(g.r, g.tipo, g.titulo)}</div>`).join("") +
      `<p class="meta">Respondido em ${seg} s · ${passos.children.length} consulta(s) ao app SES com o seu login</p>`);
    passos.classList.add("done");
  } catch (e) {
    messages.length = tamanhoAntes;  // descarta a pergunta que falhou para não deixar o histórico pela metade
    const msg = e.status === 401 || e.status === 403 ? "Sua sessão do Qlik não foi aceita. Recarregue a página e entre de novo."
      : e.status === 429 ? "Muitas perguntas em pouco tempo. Aguarde um minuto e tente de novo."
      : (e.message || "Não foi possível falar com o assistente agora.");
    card.querySelector(".loading")?.remove();
    card.insertAdjacentHTML("beforeend", `<p class="err">${esc(msg)}</p>`);
    console.warn("assistente", e);
  } finally {
    ocupado = false; $("as-enviar").disabled = false;
  }
}

let pronto = false;
export function abrirAssistente() {
  if (pronto) return; pronto = true;
  auth.setDefaultHostConfig(HOST);
  if (!C.assistantUrl) {
    $("as-form").hidden = true; $("as-chips").hidden = true;
    $("as-respostas").innerHTML = `<div class="ans"><p class="err">O assistente ainda não foi configurado: falta o endereço do serviço (assistantUrl em config.js). Use “Monte a consulta” enquanto isso.</p></div>`;
    return;
  }
  $("as-chips").innerHTML = SUGESTOES.map(s => `<button type="button">${esc(s)}</button>`).join("");
  $("as-chips").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { $("as-q").value = b.textContent; perguntar(b.textContent); } });
  $("as-form").addEventListener("submit", e => { e.preventDefault(); const q = $("as-q").value.trim(); if (q) { $("as-q").value = ""; perguntar(q); } });
  $("as-nova").addEventListener("click", () => { messages = []; resultados = {}; $("as-respostas").innerHTML = ""; $("as-q").focus(); });
}

window.SESAssistente = { abrir: abrirAssistente };
window.SESAbrirPergunte?.();
