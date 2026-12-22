# Protocolo GROWTHIA-ORQ/2 (ChatGPT → Drive → n8n → MC11 → Drive)

## Flujo
1. Quien solicita (ChatGPT de Marco) crea **un Google Doc** en `GROWTHIA_ORCHESTRATOR/01_SOLICITUDES` cuyo único contenido es el JSON de la solicitud. También se aceptan `.json` y `.txt`. No se exige que ChatGPT cree archivos JSON.
2. `GROWTHIA-ORCHESTRATOR-001` sondea la carpeta cada **N minutos** (por defecto 2), verifica la integridad de los controles, descarga el documento como texto y lo mueve a `02_EN_PROCESO`.
3. Llama a `GROWTHIA-MC11-GATE-002` (validación + autorización MC11 + ejecución de la operación permitida).
4. Mueve el archivo a `03_RESULTADOS` (EN_REVISION/ENTREGADA) o `04_RECHAZADOS` (el resto), añade una fila a la hoja **GROWTHIA_RESULTADOS** y otra a **GROWTHIA_AUDITORIA** (`05_AUDITORIA`).
5. ChatGPT lee el resultado en la hoja GROWTHIA_RESULTADOS buscando su `id_solicitud`.

Nada que venga de Drive se interpreta como código ni se envía a una IA: solo se acepta un JSON con campos y valores cerrados.

## Solicitud (todos los campos son obligatorios; no se admiten campos extra)
| Campo | Regla |
|---|---|
| protocolo | `"GROWTHIA-ORQ/2"` |
| id_solicitud | `GRW-AAAAMMDD-XXXX` (4-12 letras mayúsculas/dígitos). Único para siempre. |
| proyecto | `A-Z 0-9 -`, 3-32. Debe coincidir con la autorización. |
| fecha_creacion | ISO 8601 UTC; no futura (>5 min) ni con más de 7 días |
| objetivo | Texto 15-500 caracteres |
| workflow | Nombre lógico del registro cerrado. `resumen_ventas` o `conciliacion_cobros` |
| parametros | Esquema estricto del workflow (ver abajo) |
| alcance | `"datos_ficticios"`. `conciliacion_cobros` admite además `"datos_seudonimizados"`, solo por Drive |
| criterios_aceptacion | 1-20 textos de 5-300 caracteres |
| autorizacion | **Solo** `{"auth_id": "..."}`. La aprobación nunca se autodeclara. |
| costos | `{"monto_estimado": >=0, "moneda": "CLP"|"USD"}` |
| expira | ISO 8601, futura, máximo 7 días después de fecha_creacion |
| estado | `"PENDIENTE"` |
| control | Bloque PRE_EXEC firmado (C01–C07). Sin él la solicitud se rechaza. Ver `CONTROL_Q09.md` |

Parámetros de `conciliacion_cobros`: los genera `control/preparar_conciliacion.mjs`; ver `CONCILIACION_JAZONE.md`.

Parámetros de `resumen_ventas`: `moneda` (CLP/USD), `iva_pct` (0-100, opcional), `items` (1-100 elementos `{sku: A-Z0-9- ≤20, cantidad: entero 1-1e6, precio_unitario: 0-1e9}`, sku sin repetir). `demora_prueba_ms` solo en proyectos `DEMO-` (para pruebas de interrupción).

### Ejemplo
```json
{"protocolo":"GROWTHIA-ORQ/2","id_solicitud":"GRW-20261204-MARCO01","proyecto":"DEMO-MARCO",
 "fecha_creacion":"2026-12-04T18:00:00Z","objetivo":"Resumen de ventas ficticias para validar la integración",
 "workflow":"resumen_ventas","parametros":{"moneda":"CLP","iva_pct":19,
 "items":[{"sku":"A-001","cantidad":3,"precio_unitario":1500},{"sku":"B-002","cantidad":1,"precio_unitario":9990}]},
 "alcance":"datos_ficticios","criterios_aceptacion":["Total calculado con IVA 19%"],
 "autorizacion":{"auth_id":"AUT-MARCO-PRUEBA-01"},"costos":{"monto_estimado":0,"moneda":"CLP"},
 "expira":"2026-12-06T18:00:00Z","estado":"PENDIENTE",
 "control":{"...":"ver control/pruebas/demo.mjs"}}
```

## Resultado (fila en GROWTHIA_RESULTADOS)
`id_solicitud, fecha_ejecucion, estado_final, workflow, proyecto, resultado_json, evidencias, errores, costo_ia, costo_infra, execution_id, archivo_solicitud`

Estados: `EN_REVISION` (ejecutada, resultado retenido), `ENTREGADA` (dictamen aceptado, incluye el resultado), `RECHAZADA_REVISION`, `RECHAZADA` (con motivos en `errores`), `ERROR` (falló la operación), `EN_CURSO` (otra ejecución la tiene tomada; se reintenta).

## Controles (técnicos, dentro de n8n; no dependen del canal)
| Riesgo | Control |
|---|---|
| Duplicada | `id_solicitud` registrado en la tabla `orq_solicitudes`; mismo id → RECHAZADA (DUPLICADA) |
| Manipulada | Hash SHA-256 del JSON canónico; mismo id con contenido distinto → RECHAZADA (MANIPULADA) |
| Expirada | `expira` y antigüedad de `fecha_creacion` |
| No autorizada | `auth_id` debe existir en `orq_autorizaciones` (tabla que solo escribe un humano): ACTIVA, aprobada por Miguel, vigente, mismo proyecto, workflow y canal permitidos, usos disponibles |
| Gasto no autorizado | `costos.monto_estimado` ≤ `monto_max` de la autorización y misma moneda |
| Workflow no permitido | Registro cerrado nombre lógico → workflow interno; nunca se ejecuta un id o nombre recibido |
| Alteración de parámetros | Esquema estricto por workflow; campos extra → RECHAZADA |
| Origen | Propietario y último editor del archivo deben ser la cuenta Google autorizada; tipo de archivo permitido |
| Interrupción | Estado EN_PROCESO con marca de tiempo; tras 120 s se recupera (máx. 3 intentos) sin consumir otro uso |
| Evasión | La operación solo acepta llamadas del gate (`callerPolicy`) con ticket de un solo uso; el orquestador verifica que gate y operación sigan en la versión aprobada antes de procesar |

## Frecuencia de sondeo
Nodo **Sondeo programado** (Schedule Trigger) de `GROWTHIA-ORCHESTRATOR-001`: cambiar `minutesInterval`. No hace falta volver a aprobar integridad (cubre gate y operación); sí hay que republicar el orquestador.

Cuota estimada: cada sondeo vacío hace 1 consulta a Drive. Cada 2 min = 720 consultas/día, muy por debajo de la cuota gratuita de la API de Drive. Cada solicitud agrega ~6 llamadas (descarga, 2 movimientos, 2 filas en Sheets).
