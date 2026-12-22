# Instrucciones para Marco: prueba real desde ChatGPT Plus

> **Vale solo para la versión anterior (protocolo ORQ/1, commit `ac45cf9`).** Con el control Q09 instalado, esta solicitud se rechaza por Gate omitido. Usa `CONTROL_Q09.md`.

**Requisito previo (lo confirma Claude antes de que empieces):** n8n está encendido, el orquestador publicado y la autorización `AUT-MARCO-PRUEBA-01` sembrada por Miguel.

## Datos de la prueba
| Dato | Valor |
|---|---|
| Carpeta de solicitudes | `GROWTHIA_ORCHESTRATOR/01_SOLICITUDES` (id `1rbPW7IjfPwGFXvq6ggWWOB5STmBS-Cqx`) |
| Hoja de resultados | `GROWTHIA_RESULTADOS` en `03_RESULTADOS` (id `1PlMgkIVsYqgnbsk6QITmdTFUL1YyWn3tdTbcdcMI3UE`) |
| Autorización | `AUT-MARCO-PRUEBA-01` (proyecto `DEMO-MARCO`, `resumen_ventas`, canal drive, gasto máx. 0, 3 usos, 7 días) |
| Proyecto | `DEMO-MARCO` |
| Cuenta Google | la misma de GrowthIA (`marco.growthia@…`). Otra cuenta será rechazada por origen. |

## Paso 1: conectar Google Drive en ChatGPT
ChatGPT → Configuración → Aplicaciones/Conectores → Google Drive → conectar con la cuenta de GrowthIA. No uses ChatGPT Work ni la API de OpenAI.

## Paso 2: pedirle a ChatGPT que cree la solicitud
Copia este mensaje en ChatGPT (cambia la fecha de hoy y el sufijo del id si repites):

> Crea un Google Doc nuevo dentro de la carpeta de Google Drive "GROWTHIA_ORCHESTRATOR/01_SOLICITUDES". Nómbralo `GRW-20261204-MARCO01`. Su contenido debe ser **exactamente** este JSON, sin texto adicional, sin formato y sin bloque de código:
>
> `{"protocolo":"GROWTHIA-ORQ/1","id_solicitud":"GRW-20261204-MARCO01","proyecto":"DEMO-MARCO","fecha_creacion":"<AHORA en ISO UTC>","objetivo":"Resumen de ventas ficticias para validar la integración ChatGPT-n8n","workflow":"resumen_ventas","parametros":{"moneda":"CLP","iva_pct":19,"items":[{"sku":"A-001","cantidad":3,"precio_unitario":1500},{"sku":"B-002","cantidad":1,"precio_unitario":9990}]},"alcance":"datos_ficticios","criterios_aceptacion":["Total calculado con IVA 19%"],"autorizacion":{"auth_id":"AUT-MARCO-PRUEBA-01"},"costos":{"monto_estimado":0,"moneda":"CLP"},"expira":"<AHORA + 1 día en ISO UTC>","estado":"PENDIENTE"}`
>
> Después confírmame el nombre y el enlace del documento creado.

Reglas: `id_solicitud` nuevo en cada intento (`GRW-AAAAMMDD-` + 4 a 12 letras mayúsculas o dígitos); `expira` como máximo 7 días después de `fecha_creacion`.

## Paso 3: esperar y leer el resultado (2 a 4 minutos)
> Abre la hoja de cálculo "GROWTHIA_RESULTADOS" en Google Drive y dime la fila cuyo id_solicitud es GRW-20261204-MARCO01: estado_final, resultado_json y errores.

Resultado esperado: `estado_final = EJECUTADA`, total con IVA = **17.243 CLP** (neto 14.490 + IVA 2.753). El documento debe haber pasado a `03_RESULTADOS`.

## Paso 4 (opcional): prueba de rechazo
Repite el paso 2 con el **mismo** id → debe quedar `RECHAZADA` por duplicada, en `04_RECHAZADOS`.

## Qué reportar a Claude
1. Si ChatGPT pudo crear el Doc (sí/no, y el mensaje exacto si falló o si pidió permisos).
2. Si el Doc quedó en la carpeta correcta y con solo el JSON.
3. Si ChatGPT pudo leer la hoja y qué fila devolvió.
4. Captura del chat de ChatGPT (sin datos privados).

Si ChatGPT **no puede escribir en Drive** (solo lectura), avísalo: es un dato válido para la evaluación. La alternativa sin costo es que ChatGPT entregue el JSON y tú lo pegues en un Google Doc nuevo en `01_SOLICITUDES`; el resto del flujo es idéntico.
