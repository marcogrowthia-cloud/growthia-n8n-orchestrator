# growthia-n8n-orchestrator

Infraestructura reproducible de n8n para GrowthIA: Fase 1 (PoC + MC11) y Fase 2 (orquestador ChatGPT → Drive → n8n con MC11). **Este repositorio no contiene secretos.** Las claves viven en `deploy/secrets/` (ignorado por git) y en el gestor de contraseñas de Miguel.

## Estructura
- `deploy/`: `docker-compose.yml`, `install.sh` / `install.ps1` (instalación y recuperación), `backup.sh` / `backup.ps1`, `bootstrap.mjs` (crea tablas, credenciales, workflows, integridad; idempotente).
- `workflows/fase1`, `workflows/fase2`: plantillas JSON sin secretos (los ids se resuelven en bootstrap). `gen2.py` + `snippets2.js` las generan.
- `tests/`: pruebas del gate, interrupción/recuperación, evasión y MCP OAuth.
- `evidencias/`: resultados reales de las pruebas.
- `control/`: núcleo Q09 (PRE_EXEC y PRE_DELIVERY), firma, pruebas y candidato original con sus 70 pruebas. Ver `docs/CONTROL_Q09.md`.
- `control/preparar_conciliacion.mjs`: primera operación real, conciliar atenciones y cobros de JazOne. Ver `docs/CONCILIACION_JAZONE.md`.
- `control/cruzada.mjs`: auditoría cruzada entre Claude y GPT con firma de Miguel. Ver `docs/AUDITORIA_CRUZADA.md`.
- `validacion/`: casos aislados DEMO-JAZONE y DEMO-SERVIA, con datos ficticios.
- `docs/`: protocolo, seguridad, infraestructura, versiones e instrucciones para Marco.

## Instalación sin Docker (modo Node, el elegido para el PC de Miguel)
Requiere Node >= 24. En `deploy\`: `.\install-node.ps1 -AutorizarPruebaMarco -AutoStart`. Iniciar o detener: `start-n8n.ps1` / `stop-n8n.ps1`. Respaldo: `backup-node.ps1`. Recuperación: copiar la `encryption.key` original a `secrets\` y ejecutar `.\install-node.ps1 -Restore <respaldo.tgz>`.

## Instalación nueva (Docker)
1. Docker Desktop instalado. Copiar este repo a `C:\Users\migue\growthia-n8n`.
2. (Opcional, para el orquestador) dejar el JSON de la cuenta de servicio de Google en `deploy/secrets/` con nombre `google-sa*.json`.
3. `cd deploy` y `.\install.ps1` (Windows) o `./install.sh` (Linux/macOS). Para sembrar la autorización de la prueba de Marco: `node bootstrap.mjs --autorizar-prueba-marco`.
4. Abrir http://127.0.0.1:5678 . La contraseña del owner queda en `secrets/owner.pw`.

## Recuperación
1. Restaurar **primero** `secrets/encryption.key` original (sin ella las credenciales no se descifran) y los tokens de webhook del respaldo.
2. `.\install.ps1 -Restore <respaldo.tgz>` (verifica `.sha256` y exige `data/` vacía).
3. Bootstrap actualiza a la versión del repo sin borrar historial ni tablas.

Recuperación verificada en entorno aislado: respaldo de la Fase 1 restaurado con 23 filas de bitácora y 7 autorizaciones intactas (`evidencias/fase2/fase1_recuperacion_automatizada.txt`).

## Respaldo
`./backup.sh` o `.\backup.ps1`: exportación lógica de workflows y credenciales cifradas más copia fría de `data/` con SHA-256. Guardar los respaldos y `secrets/` fuera de GitHub.
