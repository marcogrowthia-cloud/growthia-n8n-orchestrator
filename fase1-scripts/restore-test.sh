#!/bin/bash
# Restauración de prueba en una instancia paralela (puerto 5679) sin tocar la instancia original.
set -euo pipefail
BK=$1; KEYFILE=${KEYFILE:-/home/claude/n8n-poc/secrets/enc.key}; R=/home/claude/n8n-restore
( cd "$BK" && sha256sum -c SHA256SUMS )
rm -rf "$R" && mkdir -p "$R/data" && tar -C "$R/data" -xzf "$BK/n8n-data.tgz" && chown -R 1000:1000 "$R/data"
docker rm -f growthia-n8n-restore >/dev/null 2>&1 || true
docker run -d --name growthia-n8n-restore -p 127.0.0.1:5679:5678 -e N8N_ENCRYPTION_KEY="$(cat "$KEYFILE")" \
  -e N8N_LISTEN_ADDRESS=0.0.0.0 -e N8N_DIAGNOSTICS_ENABLED=false -e N8N_SECURE_COOKIE=false -e GENERIC_TIMEZONE=America/Santiago \
  -v "$R/data":/home/node/.n8n n8nio/n8n:2.49.9 >/dev/null
for i in $(seq 1 30); do curl -sf localhost:5679/healthz >/dev/null && break; sleep 2; done
echo "restaurada en http://localhost:5679"
