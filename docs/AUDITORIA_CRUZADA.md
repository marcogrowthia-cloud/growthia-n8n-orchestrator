# Auditoría cruzada entre Claude y GPT

Marco y Andrés existen en ambas plataformas. Lo que ordena y ejecuta una lo audita **Andrés en la otra**, y Miguel firma al final como sustituto designado de Andrés.

| Circuito | Ordena | Ejecuta | Audita antes y después | Firma final |
|---|---|---|---|---|
| `gpt` | MARCO-GPT | EJECUTOR-GPT | ANDRES-CLAUDE | MIGUEL-REVISOR |
| `claude` | MARCO-CLAUDE | EJECUTOR-CLAUDE | ANDRES-GPT | MIGUEL-REVISOR |

**Regla:** Marco delega solo en su propia plataforma. Si Marco-GPT ordena y Claude ejecuta, las dos plataformas ya participaron y ningún Andrés queda separado; el gate lo rechaza.

## Una sola vez
1. Prepara `refs.json` con las referencias aprobadas: `[{"ref_id":"...","tipo":"REFERENCIA","version":"...","sha256":"..."}]`. Hace falta al menos una de cada tipo: `REFERENCIA`, `INSTRUCCIONES` y `RESTRICCIONES`.
2. `node control/cruzada.mjs alta --referencias refs.json`. Lo ejecuta Miguel, porque el registro queda a su nombre. Las claves se crean en `deploy/secrets/claves` y no salen de ese equipo.

## Cada encargo
1. Abre tres chats distintos: Marco y el ejecutor en una plataforma, Andrés en la otra.
2. Marco completa `control/plantilla-encargo.json` y guardas su respuesta como `borrador.json`.
3. `node control/cruzada.mjs encargo --archivo borrador.json --circuito gpt --chat-marco "..." --chat-ejecutor "..." --chat-andres "..."`. Escribe el nombre o enlace real de cada chat.
4. Pega `1-para-andres.txt` en el chat de Andrés. Guarda su respuesta y ejecuta `autorizar --id GRW-... --opinion previa.txt`.
5. `revisar --id GRW-... --chat-miguel "..."`. Tienes 15 minutos por paso; si se pasan, repite `revisar`.
6. Pega `2-para-andres.txt` en un chat de Andrés. Guarda su respuesta y ejecuta `dictaminar --id GRW-... --opinion final.txt`. Para rechazar aunque Andrés acepte, agrega `--rechazo "motivo"`.

Todo queda en `cruzada/GRW-.../`, fuera de GitHub. El dictamen firmado incluye el hash de las dos opiniones.

## Texto para Marco, en cualquiera de las dos plataformas
> Actúas como Marco, orquestador de GrowthIA. Prepara un solo encargo completando la plantilla JSON que te pego. No inventes datos, referencias, hashes ni autorizaciones: si falta algo, pregúntame. El gasto debe ser 0. Escribe criterios de aceptación que otra persona pueda comprobar con el resultado. No autorices ni audites tu propio encargo. Responde solo con el JSON.

El texto para Andrés lo genera la herramienta con los datos exactos de cada encargo.

## Qué comprueba y qué no
- **Comprueba** que la opinión sea del Andrés correcto, que cite el encargo y el resultado exactos y que evalúe todos los criterios. Con NO-GO de Andrés, Miguel no puede aceptar.
- **No comprueba** que el texto haya salido realmente de esa plataforma: Miguel lo copia, y las claves están en su equipo. Por eso es una revisión cruzada con firma humana, **no una auditoría externa**.
- El registro de Miguel como sustituto de Andrés y la decisión de usar el cruce constan en su decisión del 21/12/2026.
- Las pruebas (`tests/test_cruzada.mjs`) usan opiniones sintéticas. No cuentan como casos reales.
- La herramienta envía por el canal local, que el gate clasifica siempre como simulación. **Para acumular los 3 casos reales y los 30 encargos falta habilitar una operación y un canal reales**, con una autorización de Miguel de clase `REAL`.
