// Consultas ao app SES direto no Engine do Qlik, com o login do visitante.
// Usado pelo construtor guiado (aqui) e pelas ferramentas do assistente (assistente.js).
// As consultas rodam num estado alternativo ("SESConsulta"), então os filtros do painel não interferem.

const CAT = window.SES_CATALOG;
const $ = id => document.getElementById(id);
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

const ESTADO = "SESConsulta";
let estadoP = null;
const doc = async () => {
  const d = await window.SESGetDoc();
  if (!estadoP) estadoP = d.addAlternateState(ESTADO).then(() => ESTADO).catch(() => "$");
  return { d, estado: await estadoP };
};

const valor = v => (v && typeof v.qNumber !== "undefined") ? v : (v?.qValue || v);

// Avalia uma expressão (sem o "=" inicial) no estado da consulta.
export async function avaliar(expr) {
  const { d, estado } = await doc();
  const e = expr.trim().replace(/^=/, "");
  // EvaluateEx sempre usa o estado padrão; usamos um hypercube sem dimensão para respeitar o estado da consulta.
  const r = await cubo({ dimensions: [], measures: [{ label: "valor", expression: e, unit: "número" }], sort: "measure_desc", limit: 1 }, d, estado);
  const c = r.rows[0]?.v[0];
  return { text: r.rows[0]?.vt[0] ?? "-", number: typeof c === "number" ? c : null };
}

// Hypercube: { dimensions: [campo], measures: [{label, expression, unit}], sort, limit }
export async function consultar(q) {
  const { d, estado } = await doc();
  return cubo(q, d, estado);
}

async function cubo(q, d, estado) {
  const nd = q.dimensions.length, nm = q.measures.length;
  if (!nm) throw new Error("Informe ao menos uma medida.");
  const limit = Math.max(1, Math.min(200, q.limit || 50));
  const sortMeasure = q.sort !== "dimension_asc";
  for (const m of q.measures) {
    const c = await d.checkExpression(m.expression.trim().replace(/^=/, ""));
    const ruins = (c.qBadFieldNames || []).map(b => m.expression.trim().replace(/^=/, "").substr(b.qFrom, b.qCount));
    if (c.qErrorMsg || ruins.length) throw new Error(`Expressão inválida em "${m.label}": ${c.qErrorMsg || "campo inexistente " + ruins.join(", ")}`);
  }
  for (const f of q.dimensions) {
    const c = await d.checkExpression(`Count([${f}])`);
    if (c.qErrorMsg || c.qBadFieldNames?.length) throw new Error(`Campo inexistente: ${f}`);
  }
  const props = {
    qInfo: { qType: "ses-consulta" },
    qStateName: estado === "$" ? undefined : estado,
    qHyperCubeDef: {
      qStateName: estado === "$" ? undefined : estado,
      qDimensions: q.dimensions.map(f => ({ qDef: { qFieldDefs: [f], qSortCriterias: [{ qSortByNumeric: 1, qSortByAscii: 1 }] }, qNullSuppression: true })),
      qMeasures: q.measures.map((m, i) => ({ qDef: { qDef: m.expression.trim().replace(/^=/, ""), qLabel: m.label },
        qSortBy: i === 0 && sortMeasure ? { qSortByNumeric: q.sort === "measure_asc" ? 1 : -1 } : {} })),
      qInterColumnSortOrder: sortMeasure ? [nd, ...Array.from({ length: nd }, (_, i) => i), ...Array.from({ length: nm - 1 }, (_, i) => nd + 1 + i)]
                                         : [...Array.from({ length: nd + nm }, (_, i) => i)],
      qSuppressZero: nd > 0,
      qInitialDataFetch: [{ qTop: 0, qLeft: 0, qWidth: nd + nm, qHeight: limit }],
    },
  };
  const obj = await d.createSessionObject(props);
  try {
    const lay = await obj.getLayout();
    const hc = lay.qHyperCube;
    if (hc.qError) throw new Error("Erro do Qlik: " + (hc.qError.qErrorCode ?? ""));
    const erros = (hc.qMeasureInfo || []).map((m, i) => m.qError ? `${q.measures[i].label}: expressão inválida` : null).filter(Boolean);
    if (erros.length) throw new Error(erros.join("; "));
    const mat = hc.qDataPages?.[0]?.qMatrix || [];
    return {
      dims: q.dimensions.map(f => (CAT.dims.find(x => x.field === f)?.label) || f),
      fields: q.dimensions,
      meas: q.measures.map(m => ({ label: m.label, unit: m.unit, expression: m.expression })),
      rows: mat.map(r => ({ d: r.slice(0, nd).map(c => c.qText), v: r.slice(nd).map(c => typeof c.qNum === "number" && isFinite(c.qNum) ? c.qNum : null), vt: r.slice(nd).map(c => c.qText) })),
      total: hc.qSize?.qcy ?? mat.length,
    };
  } finally {
    d.destroySessionObject(obj.id).catch(() => {});
  }
}

// Valores de um campo que contêm um texto.
export async function buscarValores(campo, texto) {
  const t = String(texto || "").replace(/["*]/g, "").trim();
  const r = await consultar({ dimensions: [campo], measures: [{ label: "n", expression: `Count({<[${campo}]={"*${t}*"}>} DISTINCT [${campo}])`, unit: "número" }], sort: "dimension_asc", limit: 30 });
  return r.rows.filter(x => x.v[0] > 0).map(x => x.d[0]);
}

// ---------- formatação e gráficos ----------
const nf1 = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const nf0 = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
export const fmt = (v, unit) => {
  if (v === null || v === undefined || !isFinite(v)) return "–";
  if (unit === "%") return nf1.format(v * 100) + "%";
  if (unit === "R$") {
    const a = Math.abs(v);
    if (a >= 1e9) return "R$ " + nf1.format(v / 1e9) + " bi";
    if (a >= 1e6) return "R$ " + nf1.format(v / 1e6) + " mi";
    if (a >= 1e3) return "R$ " + nf1.format(v / 1e3) + " mil";
    return "R$ " + nf0.format(v);
  }
  return Math.abs(v) >= 1e4 ? new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 }).format(v) : new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(v);
};
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const rotuloDim = (campo, t) => campo === "Mes" && /^\d+$/.test(t) ? MESES[+t - 1] || t : t;

export function grafico(r, tipo, titulo) {
  const cab = titulo ? `<p class="chart-t">${esc(titulo)}</p>` : "";
  if (!r.rows.length) return cab + `<p class="err">A consulta não retornou linhas.</p>`;
  const u = r.meas[0].unit;
  if (tipo === "kpi" || r.dims.length === 0) {
    return cab + `<div class="kpis">${r.meas.map((m, i) => `<div><span>${esc(m.label)}</span><b>${esc(fmt(r.rows[0].v[i], m.unit))}</b></div>`).join("")}</div>`;
  }
  if (tipo === "tabela" || r.dims.length > 1) return cab + tabela(r);
  const vals = r.rows.slice(0, 40);
  const max = Math.max(...vals.map(x => Math.abs(x.v[0] ?? 0))) || 1;
  const comp = r.meas[1] && r.meas[1].unit === u ? 1 : -1;  // segunda medida = ano anterior
  const delta = x => comp > 0 && x.v[1] && x.v[0] !== null ? (u === "%" ? x.v[0] - x.v[1] : x.v[0] / x.v[1] - 1) : null;
  const fd = dl => `${dl >= 0 ? "+" : ""}${nf1.format(dl * 100)}${u === "%" ? " p.p." : "%"}`;
  const campo = r.fields?.[0];
  if (tipo === "colunas") {
    const dense = vals.length > 12;
    return cab + `<div class="cols${dense ? " dense" : ""}">${vals.map(x => `<div title="${esc(rotuloDim(campo, x.d[0]))}: ${esc(fmt(x.v[0], u))}"><em>${dense ? "" : esc(fmt(x.v[0], u))}</em><i style="height:${Math.max(1, Math.abs(x.v[0] ?? 0) / max * 100)}%"></i><span>${esc(rotuloDim(campo, x.d[0]))}</span></div>`).join("")}</div>`;
  }
  return cab + `<div class="bars">${vals.map(x => { const dl = delta(x); return `<div><span title="${esc(x.d[0])}">${esc(rotuloDim(campo, x.d[0]))}</span><i><b style="width:${Math.max(1, Math.abs(x.v[0] ?? 0) / max * 100)}%"></b></i><em>${esc(fmt(x.v[0], u))}${dl === null ? "" : ` <small class="${dl >= 0 ? "up" : "down"}">${fd(dl)}</small>`}</em></div>`; }).join("")}</div>`;
}

export function tabela(r) {
  const campo = r.fields?.[0];
  const head = [...r.dims, ...r.meas.map(m => m.label)].map(h => `<th>${esc(h)}</th>`).join("");
  const body = r.rows.map(x => `<tr>${x.d.map((t, i) => `<td>${esc(i === 0 ? rotuloDim(campo, t) : t)}</td>`).join("")}${x.v.map((v, i) => `<td class="n">${esc(fmt(v, r.meas[i].unit))}</td>`).join("")}</tr>`).join("");
  return `<div class="scroll"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

export const csv = r => {
  const linhas = [[...r.dims, ...r.meas.map(m => m.label)], ...r.rows.map(x => [...x.d, ...x.v.map(v => v ?? "")])];
  return linhas.map(l => l.map(c => /[;"\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : c).join(";")).join("\n");
};

// ---------- período mais recente ----------
let ultimoP = null;
export const ultimoPeriodo = () => ultimoP || (ultimoP = (async () => {
  const r = await consultar({ dimensions: [], measures: [
    { label: "ano", expression: "Max({1} Ano)", unit: "número" },
    { label: "mes", expression: "Num(Month(Max({1<Ano={$(=Max({1} Ano))}>} Periodo)))", unit: "número" },
    { label: "min", expression: "Min({1} Ano)", unit: "número" }], sort: "measure_desc", limit: 1 });
  return { ano: r.rows[0].v[0], mes: r.rows[0].v[1], anoMin: r.rows[0].v[2] };
})().catch(e => { ultimoP = null; throw e; }));
export const nomeMes = m => MESES[m - 1];

// ---------- construtor guiado ----------
const periodoSet = (ano, mes, anoIni) => anoIni ? `Ano={">=${anoIni}<=${ano}"}, Mes={"<=${mes}"}` : `Ano={${ano}}, Mes={"<=${mes}"}`;

let pronto = false;
export async function abrirConstrutor() {
  if (pronto) return; pronto = true;
  const f = $("cq-form");
  const grupos = [...new Set(CAT.measures.map(m => m.group))];
  $("cq-medida").innerHTML = grupos.map(g => `<optgroup label="${esc(g)}">${CAT.measures.filter(m => m.group === g).map(m => `<option value="${m.id}">${esc(m.label)}</option>`).join("")}</optgroup>`).join("");
  $("cq-medida").value = "PD_excVGBL";
  const p = await ultimoPeriodo().catch(() => null);
  const anoMax = p?.ano || new Date().getFullYear(), anoMin = p?.anoMin || anoMax - 20;
  $("cq-ano").innerHTML = Array.from({ length: anoMax - anoMin + 1 }, (_, i) => anoMax - i).map(a => `<option>${a}</option>`).join("");
  $("cq-mes").innerHTML = MESES.map((m, i) => `<option value="${i + 1}">${m}</option>`).join("");
  $("cq-mes").value = p?.mes || 12;
  const sync = () => {
    const m = CAT.measures.find(x => x.id === $("cq-medida").value);
    const atual = $("cq-dim").value;
    $("cq-dim").innerHTML = `<option value="">Total, sem quebra</option>` + CAT.dims.filter(d => m.dims.includes(d.field)).map(d => `<option value="${esc(d.field)}">${esc(d.label)}</option>`).join("");
    $("cq-dim").value = atual === "" || m.dims.includes(atual) ? atual : (m.dims.includes("Entidade") ? "Entidade" : "");
    if (!$("cq-dim").dataset.ok) { $("cq-dim").dataset.ok = 1; $("cq-dim").value = "Entidade"; }
    const dim = $("cq-dim").value, tempo = dim === "Ano" || dim === "Mes";
    $("cq-top").disabled = !dim || tempo;
    $("cq-comp").disabled = dim === "Ano";
    if (dim === "Ano") $("cq-comp").checked = false;
    $("cq-filtro-campo").innerHTML = `<option value="">Sem filtro</option>` + CAT.dims.filter(d => m.dims.includes(d.field) && d.field !== "Ano" && d.field !== "Mes" && d.field !== dim).map(d => `<option value="${esc(d.field)}">${esc(d.label)}</option>`).join("");
  };
  $("cq-ano").addEventListener("change", () => { $("cq-mes").value = +$("cq-ano").value === anoMax ? (p?.mes || 12) : 12; });
  $("cq-medida").addEventListener("change", sync);
  $("cq-dim").addEventListener("change", sync);
  sync();
  f.addEventListener("submit", e => { e.preventDefault(); executar(); });
  $("cq-result").addEventListener("click", e => {
    const b = e.target.closest("[data-copiar]"); if (!b) return;
    navigator.clipboard?.writeText(b.closest(".ans").querySelector("pre[data-csv]").textContent).then(() => { b.textContent = "Copiado"; setTimeout(() => b.textContent = "Copiar CSV", 1500); }).catch(() => {});
  });
}

async function executar() {
  const m = CAT.measures.find(x => x.id === $("cq-medida").value);
  const dim = $("cq-dim").value, ano = +$("cq-ano").value, mes = +$("cq-mes").value;
  const comp = $("cq-comp").checked && dim !== "Ano";
  const top = +$("cq-top").value;
  const fc = $("cq-filtro-campo").value, fv = $("cq-filtro-valor").value.trim().replace(/"/g, "");
  const filtro = fc && fv ? `, [${fc}]={"*${fv}*"}` : "";
  const anoIni = dim === "Ano" ? Math.max(ano - 9, 2000) : null;
  const P = periodoSet(ano, mes, anoIni) + filtro;
  const expr = m.expr.replaceAll("{P}", P);
  const meas = [{ label: dim === "Ano" ? m.label : `${m.label} ${ano}`, expression: expr, unit: m.unit }];
  if (comp) meas.push({ label: `${m.label} ${ano - 1}`, expression: m.expr.replaceAll("{P}", periodoSet(ano - 1, mes) + filtro), unit: m.unit });
  const tempo = dim === "Ano" || dim === "Mes";
  const periodo = mes === 12 ? (dim === "Ano" ? "ano completo" : `${ano}`) : `jan–${MESES[mes - 1]}${dim === "Ano" ? " de cada ano" : ` ${ano}`}`;
  const titulo = `${m.label}${dim ? " por " + (CAT.dims.find(d => d.field === dim)?.label || dim).toLowerCase() : ""} · ${periodo}${fc && fv ? ` · ${CAT.dims.find(d => d.field === fc)?.label}: “${fv}”` : ""}`;
  const card = document.createElement("article");
  card.className = "ans";
  card.innerHTML = `<p class="q">${esc(titulo)}</p><p class="loading"><i></i>Consultando o app SES…</p>`;
  $("cq-result").prepend(card);
  try {
    const r = await consultar({ dimensions: dim ? [dim] : [], measures: meas, sort: tempo ? "dimension_asc" : "measure_desc", limit: !dim ? 1 : (tempo ? 40 : (top || 200)) });
    const tipo = !dim ? "kpi" : (tempo ? "colunas" : "barras");
    const extra = r.total > r.rows.length ? `<p class="meta">Mostrando ${r.rows.length} de ${r.total} linhas.</p>` : "";
    card.innerHTML = `<p class="q">${esc(titulo)}</p>
      <p class="meta">Mesmo cálculo dos KPIs do painel (${esc(m.source)}), sem os filtros das outras abas.</p>
      ${grafico(r, tipo, "")}${extra}
      <details><summary>Ver tabela</summary>${tabela(r)}</details>
      <div class="actions">
        <button class="btn ghost copy" type="button" data-copiar>Copiar CSV</button>
        <details><summary>Expressão Qlik</summary><pre>${esc(meas.map(x => x.label + ":\n" + x.expression).join("\n\n"))}</pre></details>
      </div><pre data-csv hidden>${esc(csv(r))}</pre>`;
  } catch (e) {
    card.innerHTML = `<p class="q">${esc(titulo)}</p><p class="err">Não foi possível consultar: ${esc(e.message || e)}</p>`;
    console.warn("consulta", e);
  }
}

window.SESQuery = { consultar, avaliar, buscarValores, grafico, tabela, fmt, ultimoPeriodo, nomeMes, abrirConstrutor };
window.SESAbrirPergunte?.();
