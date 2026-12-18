// Aba "Pergunte": perguntas em linguagem natural sobre o app SES.
// Usa o endpoint de perguntas do Insight Advisor (POST /api/v1/questions/actions/ask),
// o mesmo que o Qlik CLI chama com `qlik raw post v1/questions/actions/ask`.
// A chamada sai do navegador com o login OAuth do próprio visitante: cada um só vê o que já pode ver.
import { auth, questions } from "https://cdn.jsdelivr.net/npm/@qlik/api@2.35.0/+esm";

const C = window.SES_CONFIG;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

const SUGESTOES = [
  "Quais as 5 maiores entidades em prêmio direto em 2026?",
  "Prêmio direto por ano",
  "Top 10 ramos por prêmio direto em 2026",
  "Top 5 Entidade por Sinistro Ocorrido em 2026",
  "Prêmio direto por Mes em 2026",
];

const HOST = {
  host: C.host,
  authType: "oauth2",
  clientId: C.clientId,
  redirectUri: new URL("oauth-callback.html", location.href).href,
  accessTokenStorage: "session",
  autoRedirect: true,
};

let ready = false;
const setup = () => {
  if (ready) return;
  ready = true;
  auth.setDefaultHostConfig(HOST);
  $("ask-chips").innerHTML = SUGESTOES.map(s => `<button type="button">${esc(s)}</button>`).join("");
  $("ask-chips").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    $("ask-q").value = b.textContent; ask(b.textContent);
  });
  $("ask-form").addEventListener("submit", e => {
    e.preventDefault();
    const q = $("ask-q").value.trim(); if (q) ask(q);
  });
  $("answers").addEventListener("click", e => {
    const f = e.target.closest("[data-followup]");
    if (f) { $("ask-q").value = f.dataset.followup; ask(f.dataset.followup); return; }
    const c = e.target.closest(".copy");
    if (c) {
      const pre = c.parentElement.querySelector("pre");
      navigator.clipboard?.writeText(pre.textContent).then(() => { c.textContent = "Copiado"; setTimeout(() => c.textContent = "Copiar", 1500); }).catch(() => {});
    }
  });
};

// O Insight Advisor devolve as narrativas em inglês; traduzimos os modelos de frase mais comuns.
const FRASES = [
  [/^Here are some Insights I have created based upon your dataset\.?$/i, () => "Alguns destaques gerados a partir dos dados:"],
  [/^The total (.+?) is (.+?)\.$/i, (m, a, b) => `O total de ${a} é ${b}.`],
  [/^The top (\d+) items in (.+?) represent (.+?) of the total\.$/i, (m, n, a, p) => `Os ${n} maiores itens de ${a} representam ${p} do total.`],
  [/^The top (\d+) (.+?), (.+?),? represents? (.+?) of (.+?)\.$/i, (m, n, a, l, p, c) => `Os ${n} maiores em ${a} (${l.replace(/,? and /, " e ")}) representam ${p} de ${c}.`],
  [/^The top (.+?) is (.+?) with (.+?) that is (.+?) of the total\.$/i, (m, a, b, c, p) => `O maior em ${a} é ${b}, com ${p} do total de ${c}.`],
  [/^The top (.+?) is (.+?) with (.+?) that is (.+?) of (.+?)\.$/i, (m, a, b, c, p, t) => `O maior em ${a} é ${b}, com ${p} de ${c} (total ${t}).`],
  [/^The largest (.+?), (.+?), is (.+?) larger than the second largest \1, (.+?)\.$/i, (m, a, b, p, c) => `O maior em ${a}, ${b}, é ${p} maior que o segundo, ${c}.`],
  [/^(.+?) of (.+?) is represented by top (\d+) (.+?)\.$/i, (m, p, c, n, a) => `${p} de ${c} vem dos ${n} maiores em ${a}.`],
  [/^(.+?) has the largest number of (.+?) at (.+?)\.$/i, (m, b, c, v) => `${b} tem o maior valor de ${c}: ${v}.`],
  [/^(.+?) has the smallest number of (.+?) at (.+?)\.$/i, (m, b, c, v) => `${b} tem o menor valor de ${c}: ${v}.`],
];
const traduz = linha => {
  for (const [re, fn] of FRASES) { const m = linha.match(re); if (m) { linha = fn(...m); break; } }
  return linha.replace(/ where (.+?) is between (.+?) and (.+?)\.$/i, " (filtro: $1 entre $2 e $3).");
};
// Rótulos das análises sugeridas.
const rotulo = s => String(s)
  .replace(/^Control chart - /i, "Gráfico de controle: ")
  .replace(/ against rolling mean/i, " contra média móvel").replace(/ against mean/i, " contra a média")
  .replace(/ over /g, " ao longo de ").replace(/ by /g, " por ").replace(/ and /g, " e ");

// Narrativa em markdown simples -> HTML seguro.
const narrativa = txt => {
  const linhas = String(txt || "").split("\n").map(l => l.trim()).filter(Boolean);
  const itens = [], notas = [], texto = [];
  for (const l of linhas) {
    if (l.startsWith(">")) {
      const f = l.replace(/^>\s*\*?/, "").replace(/\*$/, "")
        .replace(/^Filters:/i, "Filtros:").replace(/\bfrom (.+?) to (.+?)$/i, "de $1 a $2");
      notas.push(`<p class="filters-note">${esc(f)}</p>`);
    } else if (/^[*-]\s/.test(l)) itens.push(`<li>${esc(traduz(l.replace(/^[*-]\s+/, "")))}</li>`);
    else texto.push(`<p>${esc(traduz(l))}</p>`);
  }
  return texto.join("") + (itens.length ? `<ul>${itens.join("")}</ul>` : "") + notas.join("");
};

// Frase com as entidades reconhecidas em negrito (o Qlik marca com **).
const destaque = s => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");

const comandoCLI = q => {
  const body = JSON.stringify({ text: q, app: { id: C.appId }, language: "pt-BR", enableVisualizations: true });
  return `qlik context use <seu-contexto>   # contexto apontando para ${C.host}\n` +
         `qlik raw post v1/questions/actions/ask --body '${body.replace(/'/g, "'\\''")}'`;
};

// Gráfico desenhado a partir do hypercube que o Insight Advisor devolve (resposta "nebula").
const fmtNum = (v, txt, max) => {
  if (typeof v !== "number" || !isFinite(v)) return txt ?? "";
  if (Math.abs(max) >= 10000) return new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 }).format(v);
  return txt ?? new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(v);
};
const grafico = viz => {
  const d = viz?.data, hc = d?.qHyperCube;
  if (!hc) return "";
  const dims = hc.qDimensionInfo || [], meas = hc.qMeasureInfo || [];
  const rows = (hc.qDataPages?.[0]?.qMatrix || []);
  const tipo = d.qInfo?.qType || "";
  if (!meas.length || !rows.length) return "";
  const nd = dims.length;
  if (nd === 0) {
    return `<div class="kpis">${meas.map((m, i) => { const c = rows[0][i]; return `<div><span>${esc(m.qFallbackTitle)}</span><b>${esc(fmtNum(c.qNum, c.qText, Math.abs(c.qNum)))}</b></div>`; }).join("")}</div>`;
  }
  if (nd === 1) {
    const max = Math.max(...rows.map(r => Math.abs(r[1].qNum) || 0)) || 1;
    // Dimensão numérica ou de data (ano, mês, período): ordem cronológica, em colunas.
    const chave = c => (typeof c.qNum === "number" && isFinite(c.qNum)) ? c.qNum : (/^\d{4}(-\d{2})?$/.test(c.qText) ? Number(c.qText.replace("-", ".")) : NaN);
    const validas = rows.filter(r => r[0].qText !== "-");  // "-" = valor nulo
    const tempo = validas.length > 0 && (validas.every(r => isFinite(chave(r[0]))) || (dims[0].qTags || []).some(t => t === "$date" || t === "$year"));
    const vals = tempo ? validas.filter(r => isFinite(chave(r[0]))).sort((x, y) => chave(x[0]) - chave(y[0])).slice(-30) : rows.slice(0, 24);
    const cab = `<p class="chart-t">${esc(meas[0].qFallbackTitle)} por ${esc(dims[0].qFallbackTitle)}</p>`;
    if ((tempo || /line|combo/.test(tipo)) && vals.length > 2) {
      const muitas = vals.length > 12;  // com muitas colunas, o valor fica só na dica (title)
      return cab + `<div class="cols${muitas ? " dense" : ""}">${vals.map(r => { const v = r[1].qNum; return `<div title="${esc(r[0].qText)}: ${esc(fmtNum(v, r[1].qText, max))}"><em>${muitas ? "" : esc(fmtNum(v, r[1].qText, max))}</em><i style="height:${Math.max(2, Math.abs(v) / max * 100)}%"></i><span>${esc(r[0].qText)}</span></div>`; }).join("")}</div>`;
    }
    return cab + `<div class="bars">${vals.map(r => { const v = r[1].qNum; return `<div><span>${esc(r[0].qText === "-" ? "Sem valor" : r[0].qText)}</span><i><b style="width:${Math.max(1, Math.abs(v) / max * 100)}%"></b></i><em>${esc(fmtNum(v, r[1].qText, max))}</em></div>`; }).join("")}</div>`;
  }
  const head = [...dims, ...meas].map(x => `<th>${esc(x.qFallbackTitle)}</th>`).join("");
  const maxes = meas.map((m, j) => Math.max(...rows.map(r => Math.abs(r[nd + j].qNum) || 0)));
  const body = rows.slice(0, 50).map(r => `<tr>${r.map((c, i) => `<td${i >= nd ? ' class="n"' : ""}>${esc(i >= nd ? fmtNum(c.qNum, c.qText, maxes[i - nd]) : c.qText)}</td>`).join("")}</tr>`).join("");
  return `<div class="scroll"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
};

const imagem = async (url, slot) => {
  try {
    const tok = await auth.getAccessToken({ hostConfig: HOST });
    const r = await fetch(C.host + url, { headers: tok ? { Authorization: "Bearer " + tok } : {}, credentials: tok ? "omit" : "include" });
    if (!r.ok) throw new Error(r.status);
    const blob = await r.blob();
    const img = document.createElement("img");
    img.alt = "Gráfico gerado pelo Insight Advisor";
    img.src = URL.createObjectURL(blob);
    slot.replaceWith(img);
  } catch { slot.remove(); }
};

let n = 0;
const ask = async q => {
  const id = "a" + (++n);
  const card = document.createElement("article");
  card.className = "ans"; card.id = id;
  card.innerHTML = `<p class="q">${esc(q)}</p><p class="loading"><i></i>Consultando o app SES… costuma levar de 10 a 20 segundos.</p>`;
  $("answers").prepend(card);
  const t0 = performance.now();
  try {
    const r = await questions.askQuestions({ text: q, app: { id: C.appId }, language: "pt-BR", enableVisualizations: true });
    const cr = r.data?.conversationalResponse || {};
    const rs = cr.responses || [];
    const seg = ((performance.now() - t0) / 1000).toFixed(0);
    const chart = rs.find(x => x.imageUrl);
    const viz = rs.filter(x => x.renderVisualization).map(x => grafico(x.renderVisualization)).join("");
    const narr = rs.filter(x => x.type === "narrative").map(x => narrativa(x.narrative?.text)).join("");
    const recs = rs.filter(x => x.type === "info" && x.infoType === "recommendations").flatMap(x => x.infoValues || []);
    const erros = rs.filter(x => x.type === "info" && x.infoType !== "recommendations").map(x => x.infoValues?.map(v => v.name || v).join(" ") || x.sentence?.text).filter(Boolean);
    const drill = cr.drillDownURI ? C.host + cr.drillDownURI : null;
    const vazio = !chart && !narr && !viz;
    card.innerHTML = `
      <p class="q">${destaque(cr.sentenceWithMatches || q)}</p>
      <p class="meta">Respondido em ${seg} s · em negrito, o que o Qlik reconheceu no app</p>
      ${viz || (chart ? `<span class="imgslot"></span>` : "")}
      ${narr || (vazio ? `<p class="err">O Qlik não encontrou uma resposta para essa pergunta. Tente citar um campo do app, como prêmio direto, sinistro, entidade, ramo, UF ou ano.</p>` : "")}
      ${erros.length ? `<p class="err">${esc(erros.join(" · "))}</p>` : ""}
      ${recs.length ? `<div class="chips">${recs.slice(0, 4).map(v => `<button type="button" data-followup="${esc(v.name)}">${esc(rotulo(v.name))}</button>`).join("")}</div>` : ""}
      <div class="actions">
        ${drill ? `<a href="${esc(drill)}" target="_blank" rel="noopener">Explorar no Insight Advisor</a>` : ""}
        <details><summary>Comando Qlik CLI equivalente</summary><pre>${esc(comandoCLI(q))}</pre><button class="btn ghost copy" type="button">Copiar</button></details>
      </div>`;
    if (!viz && chart) imagem(chart.imageUrl, card.querySelector(".imgslot"));
  } catch (e) {
    const status = e?.status || e?.response?.status;
    const msg = status === 403 ? "Sua conta não tem acesso ao app SES. Peça para ser incluído no space AIU Demo Apps."
      : status === 400 ? "O Qlik não conseguiu interpretar a pergunta. Tente reformular citando um campo do app."
      : "Não foi possível consultar o Qlik agora. Tente de novo em instantes.";
    card.innerHTML = `<p class="q">${esc(q)}</p><p class="err">${esc(msg)}</p>`;
    console.warn("pergunta", e);
  }
};

window.SESAsk = { open: () => { setup(); setTimeout(() => $("ask-q").focus(), 50); } };
if (location.hash === "#pergunte") window.SESAsk.open();
