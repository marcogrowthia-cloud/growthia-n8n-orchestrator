# Primera operación real: conciliar atenciones y cobros de JazOne

**Por qué esta.** Miguel delegó la elección el 21/12/2026. Es repetitiva, cuesta $0, solo lee y ataca un problema ya registrado (`HALL-20261104-001`): importes escritos como `28` en vez de `28000`, fechas futuras y cobros que no cuadran. El corte del 16/12 encontró 6 cobros coincidentes, 4 con diferencia y 1 atención sin cobro. Servia tiene 56/56 pruebas, pero no hay un proceso equivalente con datos accesibles.

**Qué entrega.** Totales de venta y cobro, estado de cada atención (`CONCILIADA`, `DIFERENCIA`, `SIN_COBRO`, `SIN_VENTA`) y alertas: posible error de unidad, fecha futura, sin comprobante, sin costo, cobro sin atención, id repetido. **Nunca corrige la planilla.**

## Datos
- La herramienta lee los CSV en el equipo de Miguel y deja solo ids internos, fechas, importes, costo y si hay comprobante. Nombres, teléfonos y observaciones no salen de ahí, y el gate los rechaza si aparecen.
- Los ids siguen siendo de JazOne: es información seudonimizada, no anónima. La verán los chats de Marco y Andrés y la carpeta de Drive del orquestador.

## Cada encargo
1. En la Base Central Operativa, descarga `Atenciones` y `Cobros` como CSV.
2. `node control/preparar_conciliacion.mjs --atenciones atenciones.csv --cobros cobros.csv --desde 2026-12-01 --hasta 2026-12-31 --auth AUT-JAZONE-CONC-01 --referencias refs.json --salida borrador.json`. Si un importe o una fecha son ambiguos, se detiene e indica la fila.
3. Marco revisa el borrador. Después sigue `AUDITORIA_CRUZADA.md` desde el paso 3.
4. Al autorizar, sube `solicitud-firmada.json` a `01_SOLICITUDES` en Drive. n8n la recoge en unos 2 minutos.

## Autorización que debe crear Miguel
Fila en `orq_autorizaciones`: auth_id `AUT-JAZONE-CONC-01`, proyecto `JAZONE`, workflows `conciliacion_cobros`, canales `drive`, alcance `datos_seudonimizados`, monto_max 0, moneda `CLP`, usos_max y expira a su criterio, estado `ACTIVA`, aprobado_por `Miguel`, clase `REAL`. Sin `clase = REAL` el encargo funciona, pero no cuenta.

## Qué cuenta como caso real
Solo un encargo con esa autorización, por Drive, con datos reales, `ENTREGADA` tras el dictamen. Repetir el mismo periodo sin cambios no debería contarse como un caso nuevo: el sistema no lo impide y lo decide Miguel. Hoy: **0/3 y 0/30**.

## Límites
- Comprueba que los registros sean coherentes entre sí, no que el dinero haya entrado: eso requiere la cartola.
- "Posible error de unidad" es una sospecha para importes menores a 1.000 CLP, no una corrección.
- El tramo por Drive con esta versión no se ha probado con una cuenta real. La primera corrida en el PC de Miguel será esa prueba.
