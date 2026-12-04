#!/usr/bin/env bash
# Respaldo: exportación lógica (Git) + snapshot en frío de data/ con SHA-256. La clave de cifrado se respalda APARTE.
set -euo pipefail
cd "$(dirname "$0")"; C=$(docker compose ps -q n8n); TS=$(date +%Y%m%d-%H%M%S); D=backups/$TS; mkdir -p "$D"
docker exec "$C" n8n export:workflow --all --separate --pretty --output=/home/node/.n8n/export-$TS/ >/dev/null
mv data/export-$TS "$D/workflows"
docker compose stop n8n >/dev/null; tar -C data -czf "$D/n8n-data.tgz" .; docker compose start n8n >/dev/null
( cd "$D" && sha256sum n8n-data.tgz > n8n-data.tgz.sha256 ); echo "$D"
