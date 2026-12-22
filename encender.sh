#!/bin/sh
# Enciende n8n y la demo con IA real (gasta API). Se apaga con Control + C.
cd "$(dirname "$0")" || exit 1
arriba() { curl -sf http://127.0.0.1:5680/healthz >/dev/null; }
if ! arriba && [ -x "$HOME/n8n-demo/node_modules/.bin/n8n" ]; then
  ./n8n/encender.sh >"$HOME/n8n-demo/n8n.log" 2>&1 & n8n=$!
  trap 'kill $n8n' EXIT; trap 'exit 0' INT TERM
  i=0; until arriba || [ $i -ge 60 ]; do sleep 1; i=$((i+1)); done
fi
echo "Abre http://localhost:8796"
N8N_URL=http://127.0.0.1:5680 uv run --env-file .env python servidor.py
