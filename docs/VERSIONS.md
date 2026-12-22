# Versiones documentadas (2026-12-04)

| Componente | Versión |
|---|---|
| n8n | 2.49.9 (stable), imagen `n8nio/n8n:2.49.9` fijada en `docker-compose.yml` |
| Node (scripts bootstrap/test, host) | ≥ 22 (probado con 22.23.5) |
| Python (tests) | 3.13 |
| Protocolo | GROWTHIA-ORQ/2 (ORQ/1 hasta `ac45cf9`) |

| Workflow | Rol | Notas |
|---|---|---|
| GROWTHIA-POC-001 | Fase 1, webhook de prueba | Huella `dacee247` idéntica en instalación nueva |
| GROWTHIA-MC11-POC-001 | Fase 1, MC11 por webhook | Se conserva por compatibilidad |
| GROWTHIA-MC11-GATE-002 | Gate MC11 único para todos los canales | Sub-workflow |
| GROWTHIA-OP-CONCILIACION | Conciliación de atenciones y cobros de JazOne, solo lectura | Solo llamable por el gate, con ticket |
| GROWTHIA-OP-RESUMEN-VENTAS | Operación permitida | Solo llamable por el gate, con ticket |
| GROWTHIA-ORCHESTRATOR-001 | Sondeo de Drive, integridad, resultados | Se publica solo si existe la credencial Google |
| GROWTHIA-REVISION-001 | Canal del revisor por webhook con token propio | Solo 127.0.0.1 |
| GROWTHIA-ORQ-PRUEBAS-LOCAL | Arnés de pruebas por webhook con token | Solo 127.0.0.1 |

Tablas de datos: `orq_solicitudes`, `orq_autorizaciones`, `orq_integridad`, `orq_log` (Fase 2); `orq_identidades`, `orq_referencias`, `orq_control`, `orq_bloqueos`, `orq_ledger` (Q09); `poc_log`, `mc11_autorizaciones` (Fase 1).

Nodos usados (verificados contra n8n-io/n8n y `validate_node_config`): Schedule Trigger 1.2, Execute Workflow Trigger 1.3, Execute Workflow 1.2, Data Table 1.1, Switch 3.2, If, Code, n8n (API), Google Drive 3, Google Sheets 4.7, Extract From File, Webhook, Respond to Webhook.

## Nota de cadena de suministro (2026-12-04)
`typescript 7.0.2` (modificado en npm el 2026-12-04 18:25 UTC) fue bloqueado por Avast WebShield como amenaza. Es dependencia peer opcional de n8n; el instalador Node fija `typescript 5.9.3` con `overrides`. No usar `--legacy-peer-deps`. Escaneo Avast del runtime resultante: 276.924 archivos, 0 infectados. Cuando npm o Avast aclaren, reevaluar.
