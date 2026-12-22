#!/usr/bin/env bash
# Levanta un n8n desechable, instala el repositorio y corre todas las suites. No toca ninguna instancia existente.
# Uso: tests/ejecutar_aislado.sh <carpeta-de-evidencias> [puerto]     (requiere Docker, Node >= 22 y Python 3)
set -euo pipefail
EV="$(mkdir -p "$1" && cd "$1" && pwd)"; PUERTO="${2:-5699}"; RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
T="$(mktemp -d)"; export N8N_CONTAINER="q09-aislado-$PUERTO" COMPOSE_PROJECT_NAME="q09-aislado-$PUERTO"
limpiar() { docker rm -f "$N8N_CONTAINER" >/dev/null 2>&1 || true; docker network rm "${COMPOSE_PROJECT_NAME}_default" >/dev/null 2>&1 || true; rm -rf "$T" 2>/dev/null || true; }
trap limpiar EXIT
cp -r "$RAIZ/deploy" "$RAIZ/workflows" "$RAIZ/control" "$RAIZ/tests" "$RAIZ/validacion" "$T/"; rm -rf "$T/deploy/secrets" "$T/deploy/data"
sed -i "s/^N8N_HOST_PORT=.*/N8N_HOST_PORT=$PUERTO/" "$T/deploy/.env.example"
mkdir -p "$T/deploy/data"; chmod 777 "$T/deploy/data"   # el contenedor escribe con uid 1000
bash "$T/deploy/install.sh" > "$EV/instalacion.txt" 2>&1 || { tail -30 "$EV/instalacion.txt"; exit 1; }
U="http://localhost:$PUERTO"; S="$T/deploy/secrets"; cd "$T"; E=0
paso() { local n="$1"; shift; echo "== $n"; "$@" > "$EV/$n.txt" 2>&1 || E=1; tail -1 "$EV/$n.txt"; grep -h '^FALLA' "$EV/$n.txt" && E=1 || true; }
paso gate python3 tests/test_gate.py "$U" "$S" "$EV/gate.json"
paso q09 node tests/test_q09.mjs "$U" "$S" "$EV/q09.json"
paso cruzada node tests/test_cruzada.mjs "$U" "$S" "$EV/cruzada.json"
paso conciliacion node tests/test_conciliacion.mjs "$U" "$S" "$EV/conciliacion.json"
# Interrupción real: n8n muere a mitad de la operación
python3 tests/test_gate.py "$U" "$S" "$EV/fase2_interrupcion.json" interrupcion > "$EV/interrupcion.txt" 2>&1 & P=$!
sleep 8; docker restart -t 0 "$N8N_CONTAINER" >/dev/null; INICIO=$(date +%s); wait $P || E=1; grep -E '^(OK|FALLA)' "$EV/interrupcion.txt" || E=1; grep -q '^FALLA' "$EV/interrupcion.txt" && E=1
for _ in $(seq 60); do curl -sf "$U/rest/settings" >/dev/null && break; sleep 1; done; sleep 4
paso recuperacion_inmediata python3 tests/test_gate.py "$U" "$S" "$EV/recuperacion_inmediata.json" recuperacion inmediata
R=$((INICIO + 135 - $(date +%s))); [ "$R" -gt 0 ] && sleep "$R"   # el gate espera 120 s antes de recuperar
paso recuperacion python3 tests/test_gate.py "$U" "$S" "$EV/recuperacion.json" recuperacion
paso evasion python3 tests/test_evasion.py "$U" "$S" "$EV/evasion.json"
exit $E
