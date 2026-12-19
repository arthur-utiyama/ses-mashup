"""Gera o catálogo de indicadores do app SES para o construtor de consultas e para o assistente.

Lê as variáveis *_YTD do app (as mesmas que alimentam os KPIs das pastas), troca o trecho de período
`Ano={$(t_Max_Ano)}, Mes={"<=$(t_Max_Mes)"}` pelo marcador {P} e testa, no Engine, quais dimensões
funcionam com cada indicador. Saídas:
  ../catalog.js       usado pelo site (construtor e ferramentas do assistente)
  prompt.json         prompt de sistema e ferramentas do assistente (usado pelo Worker)

Rode da pasta do projeto Qlik Sense, com o .env do agente:
  .venv/bin/python ses-mashup/worker/gerar_catalogo.py
"""
from __future__ import annotations

import json
import os
import re
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
PROJETO = os.path.abspath(os.path.join(AQUI, "..", ".."))
sys.path.insert(0, PROJETO)

from dotenv import load_dotenv  # noqa: E402

load_dotenv(os.path.join(PROJETO, ".env"))
from qlik_client import EngineSession, QlikAuth  # noqa: E402

APP_ID = "b1cc46df-cf0c-4507-9614-37623844e85e"

# Indicadores oferecidos (id, rótulo, variável do app, unidade, grupo)
INDICADORES = [
    ("PD", "Prêmio direto (total)", "v_PD_YTD", "R$", "Seguros"),
    ("PD_excVGBL", "Prêmio direto excl. VGBL", "v_PD_excVGBL_YTD", "R$", "Seguros"),
    ("PD_VGBL", "VGBL: prêmio direto", "v_PD_VGBL_YTD", "R$", "Seguros"),
    ("PG", "Prêmio ganho", "v_PG_YTD", "R$", "Seguros"),
    ("SinisOcorr", "Sinistro ocorrido", "v_SinisOcorr_YTD", "R$", "Seguros"),
    ("SinisDir", "Sinistro direto", "v_SinisDir_YTD", "R$", "Seguros"),
    ("DC", "Despesa comercial", "v_DespesaComercial_YTD", "R$", "Seguros"),
    ("Sinistralidade", "Sinistralidade", "v_Sinistralidade_YTD", "%", "Índices"),
    ("IndComb", "Índice combinado", "v_IndComb_YTD", "%", "Índices"),
    ("IndCombAmp", "Índice combinado ampliado", "v_IndCombAmp_YTD", "%", "Índices"),
    ("PercDCPG", "Despesa comercial / prêmio ganho", "v_Perc_DCPG_YTD", "%", "Índices"),
    ("RF", "Resultado financeiro", "v_RF_YTD", "R$", "Resultado"),
    ("LucroLiq", "Lucro líquido", "v_LucroLiq_YTD", "R$", "Resultado"),
    ("PrevContrib", "Previdência: contribuição", "v_Prev_Contrib_YTD", "R$", "Outros mercados"),
    ("CapPremio", "Capitalização: prêmio", "v_Cap_Premio_YTD", "R$", "Outros mercados"),
    ("PEResseg", "Resseguros: prêmios emitidos", "v_PE_Resseg_YTD", "R$", "Outros mercados"),
]
DIMENSOES = [
    ("Entidade", "Entidade"), ("Grupo Economico", "Grupo econômico"), ("Ramo", "Ramo"),
    ("Grupo Ramo", "Grupo de ramo"), ("UF", "UF"), ("Regiao", "Região"), ("Mercado", "Mercado"),
    ("Ano", "Ano"), ("Mes", "Mês"),
]
PERIODO = re.compile(r'Ano\s*=\s*\{\$\(t_Max_Ano\)\}\s*,\s*Mes\s*=\s*\{"<=\$\(t_Max_Mes\)"\}')


def main() -> None:
    auth = QlikAuth(os.environ["QLIK_TENANT_URL"], os.environ.get("QLIK_CLIENT_ID", ""),
                    os.environ.get("QLIK_CLIENT_SECRET", ""), os.environ.get("QLIK_SCOPE", ""),
                    os.environ.get("QLIK_API_KEY", ""))
    s = EngineSession(auth, APP_ID)

    # Variáveis do app
    h = s.doc("CreateSessionObject", {"qProp": {"qInfo": {"qType": "VL"}, "qVariableListDef": {
        "qType": "variable", "qData": {"d": "/qDefinition"}, "qShowReserved": False}}})["qReturn"]["qHandle"]
    itens = s.call(h, "GetLayout")["qLayout"]["qVariableList"]["qItems"]
    var = {v["qName"]: v.get("qDefinition", "") for v in itens}

    def resolver(nome: str) -> str:
        e = var[nome]
        for _ in range(6):
            e2 = re.sub(r"\$\((v_[A-Za-z0-9_]+)\)", lambda m: var.get(m.group(1)) or m.group(0), e)
            if e2 == e:
                break
            e = e2
        e = PERIODO.sub("{P}", e)
        if "{P}" not in e or "$(" in e:
            raise SystemExit(f"Não consegui montar o modelo de {nome}: {e[:200]}")
        return " ".join(e.split())

    ev = lambda e: s.doc("EvaluateEx", {"qExpression": e})["qValue"]  # noqa: E731
    ano = int(ev("=Max(Ano)")["qNumber"])
    teste = f'Ano={{{ano - 1}}}, Mes={{"<=12"}}'

    indicadores = []
    for iid, rotulo, nome, unidade, grupo in INDICADORES:
        expr = resolver(nome)
        dims_ok = []
        for campo, _ in DIMENSOES:
            lay = s.session_layout({"qInfo": {"qType": "t"}, "qHyperCubeDef": {
                "qDimensions": [{"qDef": {"qFieldDefs": [campo]}}],
                "qMeasures": [{"qDef": {"qDef": expr.replace("{P}", teste)}, "qSortBy": {"qSortByNumeric": -1}}],
                "qInterColumnSortOrder": [1, 0], "qSuppressZero": True,
                "qInitialDataFetch": [{"qTop": 0, "qLeft": 0, "qWidth": 2, "qHeight": 3}]}})
            mat = lay["qHyperCube"]["qDataPages"][0]["qMatrix"]
            if mat and mat[0][0]["qText"] != "-":
                dims_ok.append(campo)
        indicadores.append({"id": iid, "label": rotulo, "unit": unidade, "group": grupo, "expr": expr,
                            "dims": dims_ok, "source": nome})
        print(f"{iid:<14} {', '.join(dims_ok)}")

    # Valores de dimensões pequenas, para o assistente filtrar sem adivinhar
    def valores(campo: str) -> list:
        lay = s.session_layout({"qInfo": {"qType": "v"}, "qHyperCubeDef": {
            "qDimensions": [{"qDef": {"qFieldDefs": [campo]}}],
            "qInitialDataFetch": [{"qTop": 0, "qLeft": 0, "qWidth": 1, "qHeight": 100}]}})
        return [r[0]["qText"] for r in lay["qHyperCube"]["qDataPages"][0]["qMatrix"] if r[0]["qText"] != "-"]

    pequenas = {c: valores(c) for c in ("Mercado", "Grupo Ramo", "Regiao", "UF")}

    catalogo = {"appId": APP_ID, "measures": indicadores,
                "dims": [{"field": c, "label": l} for c, l in DIMENSOES]}
    with open(os.path.join(AQUI, "..", "catalog.js"), "w", encoding="utf-8") as f:
        f.write("// Gerado por worker/gerar_catalogo.py a partir das variáveis *_YTD do app SES.\n")
        f.write("window.SES_CATALOG = " + json.dumps(catalogo, ensure_ascii=False, indent=1) + ";\n")

    with open(os.path.join(AQUI, "prompt.json"), "w", encoding="utf-8") as f:
        json.dump({"system": sistema(indicadores, pequenas), "tools": FERRAMENTAS}, f, ensure_ascii=False, indent=1)
    print("catalog.js e prompt.json gerados")


def sistema(indicadores: list, pequenas: dict) -> str:
    linhas = []
    for m in indicadores:
        linhas.append(f"- {m['id']} | {m['label']} | unidade {m['unit']} | dimensões válidas: "
                      f"{', '.join(m['dims'])}\n  {m['expr']}")
    vals = "\n".join(f"- {c}: {', '.join(v)}" for c, v in pequenas.items())
    return f"""You answer questions about the Brazilian supervised insurance market using the Qlik Sense app "SES", built on SUSEP's statistics system (SES). Your tools run queries on the Qlik engine inside the user's own Qlik session, so you only see what the user may see.

Answer in Brazilian Portuguese, for business readers: lead with the answer, then at most a few short bullets. Every number you state must come from a tool result in this conversation. Never invent or estimate figures. If the data cannot answer the question, say so plainly and suggest the closest question it can answer.

How to compute indicators
Use these measure templates. They are the same expressions behind the app's dashboard KPIs, so your numbers will match the dashboards. Each template contains {{P}}, a placeholder for the period clause of the set analysis. Replace {{P}} with one of:
- Year to date, as the dashboards do: Ano={{2026}}, Mes={{"<=10"}} (latest year, up to the latest month with data)
- A full past year: Ano={{2025}}, Mes={{"<=12"}}
- A range of years over the same months (for series or year-over-year comparisons): Ano={{">=2017<=2026"}}, Mes={{"<=10"}}
Keep every other modifier of the template unchanged. To filter, add modifiers to the same set, for example [Grupo Ramo]={{"Automóvel"}} or Entidade={{"Porto Seguro Companhia De Seguros Gerais"}}. Put values in double quotes. For several values: Ramo={{"0531 - Automóvel - Casco", "0553 - R. C. Facultativa Veículos"}}. Wildcard search inside the set is allowed: Entidade={{"*Porto*"}}.
Only break a measure down by the dimensions listed as valid for it. Other dimensions return a single null row because the data model does not link them.
When the user says "este ano", "acumulado" or "no ano", use year to date up to the latest month. When comparing with a previous year, use the same months, as the dashboards do. The latest period with data is given at the start of the conversation.
R$ measures are in reais: present them as R$ mi or R$ bi with Brazilian formatting (R$ 193,5 bi). % measures are fractions: present them as percentages with one decimal (41,1%).
Use buscar_valores to find the exact spelling of an entity, economic group or line of business before filtering by it.

Measure templates (id | label | unit | valid dimensions, then the expression)
{chr(10).join(linhas)}

Values of small dimensions
{vals}

Data model (main fields)
- Periodo: Ano, Mes (1-12), MesNome, Periodo, MesAno
- Entidade (insurer name), Cod Entidade, [Flag Seguro Excl VGBL], Mercado, [Grupo Economico]
- Ramo (line of business, e.g. "0531 - Automóvel - Casco"), [Grupo Ramo], VGBL ("Sim"/"Não"), UF, Regiao
- Seguros: [Prêmio Direto], [Prêmio Ganho], [Sinistro Ocorrido], [Despesa Comercial], [Prêmio Direto UF], [Sinistro Direto UF]
- Balanco: [Cod Campo Balanco], [Campo Balanco], [Valor Balanco], [Movimento Balanco]
- Previdencia, Capitalizacao, Resseguros and VGBL tables hold their own value fields.
Prefer the templates. Write your own expression only when no template fits, and say in the answer that it is not a dashboard indicator.

Charts
Call mostrar_grafico when a picture helps, typically for rankings and time series, usually once per answer, with the query you want to show. Do not repeat in your text a table or list of values that you show with mostrar_grafico: in the text give the headline and the few figures that matter, and let the chart carry the full list. Use a markdown table only when you show no chart. Keep tables short: rankings up to the top 10 unless the user asks for more.
In the final answer, state the period and the filters you used, in one short line."""


FERRAMENTAS = [
    {
        "name": "consultar_dados",
        "description": "Runs a Qlik hypercube on the SES app and returns its rows. Use it for any breakdown, ranking or time series. Each measure is a full Qlik expression (a template from the system prompt with {P} replaced). Returns a query_id you can pass to mostrar_grafico, the column headers, up to `limit` rows sorted as requested, and the total row count.",
        "strict": True,
        "input_schema": {
            "type": "object",
            "additionalProperties": False,
            "properties": {
                "dimensions": {"type": "array", "items": {"type": "string"},
                               "description": "Field names to group by, e.g. [\"Entidade\"] or [\"Ano\"]. Empty for a single total row."},
                "measures": {"type": "array", "items": {
                    "type": "object", "additionalProperties": False,
                    "properties": {"label": {"type": "string"}, "expression": {"type": "string"},
                                   "unit": {"type": "string", "enum": ["R$", "%", "número"]}},
                    "required": ["label", "expression", "unit"]}},
                "sort": {"type": "string", "enum": ["measure_desc", "measure_asc", "dimension_asc"],
                         "description": "measure_desc for rankings, dimension_asc for time series."},
                "limit": {"type": "integer", "description": "Maximum rows to return, 1 to 200."},
            },
            "required": ["dimensions", "measures", "sort", "limit"],
        },
    },
    {
        "name": "avaliar_expressao",
        "description": "Evaluates one Qlik expression to a single value, e.g. a total with set analysis, Max(Ano) or a ratio.",
        "strict": True,
        "input_schema": {
            "type": "object", "additionalProperties": False,
            "properties": {"expression": {"type": "string", "description": "Qlik expression without the leading =."}},
            "required": ["expression"],
        },
    },
    {
        "name": "buscar_valores",
        "description": "Finds values of a field that contain a search text (case-insensitive), to get the exact spelling before filtering. Returns up to 30 matches.",
        "strict": True,
        "input_schema": {
            "type": "object", "additionalProperties": False,
            "properties": {"field": {"type": "string", "enum": ["Entidade", "Grupo Economico", "Ramo", "Grupo Ramo", "UF", "Regiao", "Mercado"]},
                           "search": {"type": "string"}},
            "required": ["field", "search"],
        },
    },
    {
        "name": "mostrar_grafico",
        "description": "Shows the result of a previous consultar_dados call to the user as a chart or table, below your answer.",
        "strict": True,
        "input_schema": {
            "type": "object", "additionalProperties": False,
            "properties": {"query_id": {"type": "string"},
                           "type": {"type": "string", "enum": ["barras", "colunas", "tabela", "kpi"],
                                    "description": "barras for rankings, colunas for time series, kpi for single values."},
                           "title": {"type": "string"}},
            "required": ["query_id", "type", "title"],
        },
    },
]

if __name__ == "__main__":
    main()
