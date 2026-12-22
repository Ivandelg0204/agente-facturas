#!/bin/sh
# n8n propio de esta demo: vive en ~/n8n-demo, solo escucha en este equipo y no toca ningún otro n8n.
export N8N_USER_FOLDER="$HOME/n8n-demo/datos" N8N_PORT=5680 N8N_LISTEN_ADDRESS=127.0.0.1 N8N_HOST=127.0.0.1 \
  WEBHOOK_URL=http://127.0.0.1:5680/ N8N_DIAGNOSTICS_ENABLED=false N8N_VERSION_NOTIFICATIONS_ENABLED=false \
  N8N_TEMPLATES_ENABLED=false N8N_SECURE_COOKIE=false GENERIC_TIMEZONE=America/Bogota
mkdir -p "$N8N_USER_FOLDER"
exec "$HOME/n8n-demo/node_modules/.bin/n8n" "${@:-start}"
