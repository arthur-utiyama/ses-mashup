"""Publica o assistente do Panorama SES como Cloudflare Worker.

Lê do .env da pasta do projeto Qlik Sense (não imprime nenhum segredo):
  CLOUDFLARE_API_TOKEN   token com a permissão "Workers Scripts: Edit"
  CLOUDFLARE_ACCOUNT_ID  ID da conta Cloudflare
  ANTHROPIC_API_KEY      chave da API da Anthropic (guardada como secret do Worker)

Uso, da pasta do projeto Qlik Sense:
  .venv/bin/python ses-mashup/worker/deploy_worker.py
No fim, imprime o endereço do Worker para colocar em config.js (assistantUrl).
"""
from __future__ import annotations

import json
import os
import sys

import requests
from dotenv import load_dotenv

AQUI = os.path.dirname(os.path.abspath(__file__))
PROJETO = os.path.abspath(os.path.join(AQUI, "..", ".."))
load_dotenv(os.path.join(PROJETO, ".env"))

NOME = "ses-assistente"
QLIK_HOST = "https://nordica-saas-capacity.us.qlikcloud.com"
ORIGENS = "https://arthur-utiyama.github.io,http://localhost:8765"


def exigir(nome: str) -> str:
    v = os.environ.get(nome, "").strip()
    if not v:
        sys.exit(f"Falta {nome} no .env ({os.path.join(PROJETO, '.env')}).")
    return v


def main() -> None:
    token, conta, chave = exigir("CLOUDFLARE_API_TOKEN"), exigir("CLOUDFLARE_ACCOUNT_ID"), exigir("ANTHROPIC_API_KEY")
    api = f"https://api.cloudflare.com/client/v4/accounts/{conta}"
    h = {"Authorization": f"Bearer {token}"}

    with open(os.path.join(AQUI, "prompt.json"), encoding="utf-8") as f:
        prompt = json.load(f)
    with open(os.path.join(AQUI, "worker.js"), encoding="utf-8") as f:
        codigo = f.read()
    marcador = "const PROMPT = __PROMPT__;"
    if codigo.count(marcador) != 1:
        sys.exit("worker.js sem a linha `const PROMPT = __PROMPT__;`.")
    codigo = codigo.replace(marcador, "const PROMPT = " + json.dumps(prompt, ensure_ascii=False) + ";")

    meta = {
        "main_module": "worker.js",
        "compatibility_date": "2026-12-01",
        "bindings": [
            {"type": "secret_text", "name": "ANTHROPIC_API_KEY", "text": chave},
            {"type": "plain_text", "name": "QLIK_HOST", "text": QLIK_HOST},
            {"type": "plain_text", "name": "ALLOWED_ORIGINS", "text": ORIGENS},
        ],
        "observability": {"enabled": True},
    }
    r = requests.put(f"{api}/workers/scripts/{NOME}", headers=h, files={
        "metadata": (None, json.dumps(meta), "application/json"),
        "worker.js": ("worker.js", codigo.encode("utf-8"), "application/javascript+module"),
    }, timeout=60)
    if not r.ok:
        sys.exit(f"Falha ao publicar o Worker: {r.status_code} {erros(r)}")
    print("Worker publicado.")

    # Endereço workers.dev
    r = requests.get(f"{api}/workers/subdomain", headers=h, timeout=30)
    sub = r.json().get("result", {}).get("subdomain") if r.ok else None
    if not sub:
        sys.exit("A conta ainda não tem um subdomínio workers.dev. Abra Workers & Pages no painel da Cloudflare "
                 "uma vez para criá-lo e rode este script de novo.")
    r = requests.post(f"{api}/workers/scripts/{NOME}/subdomain", headers=h,
                      json={"enabled": True, "previews_enabled": False}, timeout=30)
    if not r.ok:
        sys.exit(f"Worker publicado, mas não consegui ativar o workers.dev: {r.status_code} {erros(r)}")
    print(f"Endereço: https://{NOME}.{sub}.workers.dev")
    print("Coloque esse endereço em ses-mashup/config.js, em assistantUrl.")


def erros(r: requests.Response) -> str:
    try:
        return "; ".join(e.get("message", "") for e in r.json().get("errors", [])) or r.text[:300]
    except ValueError:
        return r.text[:300]


if __name__ == "__main__":
    main()
