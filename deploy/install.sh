#!/usr/bin/env bash
# Instalación/recuperación automatizada (Linux/macOS/WSL). Idempotente.
#   ./install.sh                      instalación nueva
#   ./install.sh --restore <tgz>      recupera un respaldo (requiere la misma N8N_ENCRYPTION_KEY en secrets/)
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p secrets data && chmod 700 secrets
[ -f secrets/encryption.key ] || { openssl rand -hex 32 > secrets/encryption.key; chmod 600 secrets/encryption.key; }
if [ "${1:-}" = "--restore" ]; then
  tgz="$2"; ( cd "$(dirname "$tgz")" && sha256sum -c "$(basename "$tgz").sha256" )
  [ -z "$(ls -A data)" ] || { echo "data/ no está vacía; aborto para no sobrescribir"; exit 1; }
  tar -C data -xzf "$tgz"
fi
umask 077; { echo "N8N_ENCRYPTION_KEY=$(cat secrets/encryption.key)"; grep -v '^N8N_ENCRYPTION_KEY' .env.example | grep -v '^#'; } > .env
[ "$(id -u)" = 0 ] && chown -R 1000:1000 data || true
docker compose up -d
node bootstrap.mjs --url "http://localhost:$(grep N8N_HOST_PORT .env | cut -d= -f2)" --secrets ./secrets --workflows ../workflows
