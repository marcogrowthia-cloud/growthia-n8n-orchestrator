#!/bin/bash
# Respaldo GrowthIA n8n POC: (1) exportación lógica de workflows y (2) snapshot completo en frío.
# La clave de cifrado (N8N_ENCRYPTION_KEY) se guarda APARTE: sin ella las credenciales del respaldo no se pueden descifrar.
set -euo pipefail
C=${C:-growthia-n8n-poc}; DATA=${DATA:-/home/claude/n8n-poc/data}; DEST=${DEST:-/home/claude/n8n-poc/backups}
TS=$(date +%Y%m%d-%H%M%S); mkdir -p "$DEST/$TS"
# 1) Exportación lógica (JSON por workflow, apta para Git). Credenciales NO se exportan aquí.
docker exec "$C" n8n export:workflow --all --separate --pretty --output=/home/node/.n8n/export-$TS/ >/dev/null
mv "$DATA/export-$TS" "$DEST/$TS/workflows"
# 2) Snapshot completo consistente: detener, comprimir carpeta de datos (SQLite, config, tablas de datos), reiniciar.
docker stop "$C" >/dev/null
tar -C "$DATA" -czf "$DEST/$TS/n8n-data.tgz" .
docker start "$C" >/dev/null
( cd "$DEST/$TS" && sha256sum n8n-data.tgz > SHA256SUMS )
echo "$DEST/$TS"
