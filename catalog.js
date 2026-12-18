// Gerado por worker/gerar_catalogo.py a partir das variáveis *_YTD do app SES.
window.SES_CATALOG = {
 "appId": "b1cc46df-cf0c-4507-9614-37623844e85e",
 "measures": [
  {
   "id": "PD",
   "label": "Prêmio direto (total)",
   "unit": "R$",
   "group": "Seguros",
   "expr": "Sum({<{P}, Periodo=, MesNome =>} [Prêmio Direto UF])",
   "dims": [
    "Entidade",
    "Grupo Economico",
    "Ramo",
    "Grupo Ramo",
    "UF",
    "Regiao",
    "Mercado",
    "Ano",
    "Mes"
   ],
   "source": "v_PD_YTD"
  },
  {
   "id": "PD_excVGBL",
   "label": "Prêmio direto excl. VGBL",
   "unit": "R$",
   "group": "Seguros",
   "expr": "Sum({<{P}, VGBL = VGBL - {\"Sim\"}, Periodo=, MesNome =>} [Prêmio Direto UF])",
   "dims": [
    "Entidade",
    "Grupo Economico",
    "Ramo",
    "Grupo Ramo",
    "UF",
    "Regiao",
    "Mercado",
    "Ano",
    "Mes"
   ],
   "source": "v_PD_excVGBL_YTD"
  },
  {
   "id": "PD_VGBL",
   "label": "VGBL: prêmio direto",
   "unit": "R$",
   "group": "Seguros",
   "expr": "Sum({<{P}, VGBL={\"Sim\"}, Periodo=, MesNome =>} [Prêmio Direto UF])",
   "dims": [
    "Entidade",
    "Grupo Economico",
    "Ramo",
    "Grupo Ramo",
    "UF",
    "Regiao",
    "Mercado",
    "Ano",
    "Mes"
   ],
   "source": "v_PD_VGBL_YTD"
  },
  {
   "id": "PG",
   "label": "Prêmio ganho",
   "unit": "R$",
   "group": "Seguros",
   "expr": "Sum({<{P}, Periodo=, MesNome =>} [Prêmio Ganho])",
   "dims": [
    "Entidade",
    "Grupo Economico",
    "Ramo",
    "Grupo Ramo",
    "Mercado",
    "Ano",
    "Mes"
   ],
   "source": "v_PG_YTD"
  },
  {
   "id": "SinisOcorr",
   "label": "Sinistro ocorrido",
   "unit": "R$",
   "group": "Seguros",
   "expr": "Sum({<{P}, Periodo=, MesNome =>} [Sinistro Ocorrido])",
   "dims": [
    "Entidade",
    "Grupo Economico",
    "Ramo",
    "Grupo Ramo",
    "Mercado",
    "Ano",
    "Mes"
   ],
   "source": "v_SinisOcorr_YTD"
  },
  {
   "id": "SinisDir",
   "label": "Sinistro direto",
   "unit": "R$",
   "group": "Seguros",
   "expr": "Sum({<{P}, Periodo=, MesNome =>} [Sinistro Direto UF])",
   "dims": [
    "Entidade",
    "Grupo Economico",
    "Ramo",
    "Grupo Ramo",
    "UF",
    "Regiao",
    "Mercado",
    "Ano",
    "Mes"
   ],
   "source": "v_SinisDir_YTD"
  },
  {
   "id": "DC",
   "label": "Despesa comercial",
   "unit": "R$",
   "group": "Seguros",
   "expr": "Sum({<{P}, Periodo=, MesNome =>} [Despesa Comercial])",
   "dims": [
    "Entidade",
    "Grupo Economico",
    "Ramo",
    "Grupo Ramo",
    "Mercado",
    "Ano",
    "Mes"
   ],
   "source": "v_DespesaComercial_YTD"
  },
  {
   "id": "Sinistralidade",
   "label": "Sinistralidade",
   "unit": "%",
   "group": "Índices",
   "expr": "(Sum({<{P}, Periodo=, MesNome =>} [Sinistro Ocorrido])/Sum({<{P}, Periodo=, MesNome =>} [Prêmio Ganho]))",
   "dims": [
    "Entidade",
    "Grupo Economico",
    "Ramo",
    "Grupo Ramo",
    "Mercado",
    "Ano",
    "Mes"
   ],
   "source": "v_Sinistralidade_YTD"
  },
  {
   "id": "IndComb",
   "label": "Índice combinado",
   "unit": "%",
   "group": "Índices",
   "expr": "(Sum({<{P}, Periodo=, MesNome =>} [Sinistro Ocorrido])-Sum({<{P}, Periodo=, MesNome=, [Flag Seguro Excl VGBL]={1}, [Cod Campo Balanco]={542, 4069, 6569}>} [Movimento Balanco])+Sum({<{P}, Periodo=, MesNome =>} [Despesa Comercial]))/(Sum({<{P}, Periodo=, MesNome =>} [Prêmio Ganho]))",
   "dims": [
    "Entidade",
    "Grupo Economico",
    "Ramo",
    "Grupo Ramo",
    "Mercado",
    "Ano",
    "Mes"
   ],
   "source": "v_IndComb_YTD"
  },
  {
   "id": "IndCombAmp",
   "label": "Índice combinado ampliado",
   "unit": "%",
   "group": "Índices",
   "expr": "(Sum({<{P}, Periodo=, MesNome =>} [Sinistro Ocorrido])-Sum({<{P}, Periodo=, MesNome=, [Flag Seguro Excl VGBL]={1}, [Cod Campo Balanco]={542, 4069, 6569}>} [Movimento Balanco])+Sum({<{P}, Periodo=, MesNome =>} [Despesa Comercial]))/(Sum({<{P}, Periodo=, MesNome =>} [Prêmio Ganho])+Sum({<{P}, Periodo=, MesNome=, [Flag Seguro Excl VGBL]={1}, [Cod Campo Balanco]={549, 4072, 6323, 6598, 545, 4073, 6324, 6599}>} [Movimento Balanco]))",
   "dims": [
    "Entidade",
    "Grupo Economico",
    "Ramo",
    "Mercado",
    "Ano",
    "Mes"
   ],
   "source": "v_IndCombAmp_YTD"
  },
  {
   "id": "PercDCPG",
   "label": "Despesa comercial / prêmio ganho",
   "unit": "%",
   "group": "Índices",
   "expr": "(Sum({<{P}, Periodo=, MesNome =>} [Despesa Comercial])/Sum({<{P}, Periodo=, MesNome =>} [Prêmio Ganho]))",
   "dims": [
    "Entidade",
    "Grupo Economico",
    "Ramo",
    "Grupo Ramo",
    "Mercado",
    "Ano",
    "Mes"
   ],
   "source": "v_Perc_DCPG_YTD"
  },
  {
   "id": "RF",
   "label": "Resultado financeiro",
   "unit": "R$",
   "group": "Resultado",
   "expr": "Sum({<{P}, Periodo=, MesNome=, [Cod Campo Balanco]={549, 4072, 6323, 6598, 545, 4073, 6324, 6599}>} [Movimento Balanco])",
   "dims": [
    "Entidade",
    "Grupo Economico",
    "Mercado",
    "Ano",
    "Mes"
   ],
   "source": "v_RF_YTD"
  },
  {
   "id": "LucroLiq",
   "label": "Lucro líquido",
   "unit": "R$",
   "group": "Resultado",
   "expr": "Sum({<{P}, Periodo=, MesNome=, [Cod Campo Balanco]={518, 6579}>} [Movimento Balanco])",
   "dims": [
    "Entidade",
    "Grupo Economico",
    "Mercado",
    "Ano",
    "Mes"
   ],
   "source": "v_LucroLiq_YTD"
  },
  {
   "id": "PrevContrib",
   "label": "Previdência: contribuição",
   "unit": "R$",
   "group": "Outros mercados",
   "expr": "Sum({<{P}, Periodo=, MesNome =>} [Contribuicao Capitalizacao])",
   "dims": [
    "Entidade",
    "Grupo Economico",
    "Ramo",
    "Grupo Ramo",
    "UF",
    "Regiao",
    "Mercado",
    "Ano",
    "Mes"
   ],
   "source": "v_Prev_Contrib_YTD"
  },
  {
   "id": "CapPremio",
   "label": "Capitalização: prêmio",
   "unit": "R$",
   "group": "Outros mercados",
   "expr": "Sum({<{P}, Periodo=, MesNome =>} [Premio Capitalizacao])",
   "dims": [
    "Entidade",
    "Grupo Economico",
    "Ramo",
    "Grupo Ramo",
    "UF",
    "Regiao",
    "Mercado",
    "Ano",
    "Mes"
   ],
   "source": "v_Cap_Premio_YTD"
  },
  {
   "id": "PEResseg",
   "label": "Resseguros: prêmios emitidos",
   "unit": "R$",
   "group": "Outros mercados",
   "expr": "Sum({<{P}, Periodo=, MesNome=, [Cod Campo Resseguro]={12058}>} [Valor Campo Resseguro])",
   "dims": [
    "Entidade",
    "Grupo Economico",
    "Ramo",
    "Grupo Ramo",
    "Mercado",
    "Ano",
    "Mes"
   ],
   "source": "v_PE_Resseg_YTD"
  }
 ],
 "dims": [
  {
   "field": "Entidade",
   "label": "Entidade"
  },
  {
   "field": "Grupo Economico",
   "label": "Grupo econômico"
  },
  {
   "field": "Ramo",
   "label": "Ramo"
  },
  {
   "field": "Grupo Ramo",
   "label": "Grupo de ramo"
  },
  {
   "field": "UF",
   "label": "UF"
  },
  {
   "field": "Regiao",
   "label": "Região"
  },
  {
   "field": "Mercado",
   "label": "Mercado"
  },
  {
   "field": "Ano",
   "label": "Ano"
  },
  {
   "field": "Mes",
   "label": "Mês"
  }
 ]
};
