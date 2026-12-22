# Control Q09: PRE_EXEC y PRE_DELIVERY

**Estado: implementado y probado en aislamiento. Q09 sigue FALLIDO y MC11 sigue LIMITED.** Faltan el dictamen de un revisor real, 3 casos reales conformes y 30 encargos consecutivos. Ninguna prueba de este repositorio cuenta para esas cifras.

**Alcance:** solo lo que pasa por `GROWTHIA-MC11-GATE-002` en n8n. No cubre conversaciones, ChatGPT Work, Claude Code ni otros repositorios.

## Flujo
```
solicitud ORQ/2 + control firmado
  -> PRE_EXEC (C01-C07) -> bitácora -> operación -> resultado RETENIDO (EN_REVISION)
  -> el revisor lee (LECTURA_REVISION, recibe acuse de un solo uso)
  -> dictamen firmado -> PRE_DELIVERY -> ENTREGADA | RECHAZADA_REVISION | NO-GO
```
La respuesta de la ejecución nunca trae el resultado. Solo sale en la lectura del revisor designado o con PRE_DELIVERY en GO. Una instalación nueva no tiene identidades registradas, así que rechaza todo hasta que Miguel las dé de alta.

## Controles
| Control | Qué exige el gate |
|---|---|
| C01 | Clasificación, especialidad y responsable, que debe ser quien firma como ejecutor |
| C02 | Firma del ejecutor con clave propia, sesión distinta y especialidad registrada |
| C03 | Verificador canónico en GO, alternativas, recursos, créditos y costo adicional 0 |
| C04 | Referencia, instrucciones y restricciones con el SHA-256 aprobado. Se comprueba al ejecutar y al entregar |
| C05 | GO previo de la contraparte y dictamen de un revisor con otra identidad, clave, sesión y controlador que ejecutor y orquestador |
| C06 | Ejecución directa del orquestador solo con justificación y alternativa descartada |
| C07 | Tras un fallo, corrección declarada. Al segundo equivalente, método bloqueado hasta que Miguel lo libere |

| Se impide | Prueba en n8n (`tests/test_q09.mjs`) |
|---|---|
| Gate omitido | N1, N1b |
| Referencia alterada | N2, N2b, N9 |
| Revisor idéntico al ejecutor y autocertificación | N3, N3b, N3c |
| Delegación ficticia | N3d |
| Autorización reutilizada | N4, N4b, N4c |
| Segundo error equivalente | N5 a N5d |
| Cierre sin evidencia | N6, N6b |
| Entrega sin aceptación | N7, N7b, N10, N10b |
| Gasto no autorizado | N8, N8b |

## Separación de funciones
| Parte | Rol en `orq_identidades` | Firma |
|---|---|---|
| Marco | ORQUESTADOR | El encargo |
| Ejecutor técnico | EJECUTOR | Que acepta el encargo |
| Contraparte | CONTRAPARTE | El GO previo, sobre las dos firmas anteriores |
| Andrés | REVISOR | La lectura y el dictamen |

El candidato Q09 ya exigía que quien autoriza el arranque no sea quien cierra (prueba MED17), y se conserva. Contraparte y revisor pueden depender de la misma entidad, pero nunca de la de Marco ni de la del ejecutor.

`controlador` es la entidad real que maneja la clave (una persona o una plataforma). **El sistema lo compara, pero no puede comprobar que sea cierto: lo acredita Miguel al registrar la identidad.** Si Claude Code ejecuta, Andrés no puede ser otra sesión de Claude Code. Dos subagentes de una misma plataforma también comparten controlador.

## Puesta en marcha
1. Cada parte genera su clave en su propio equipo: `node control/firmar.mjs generar --identidad ANDRES --clave andres.pem`. Solo entrega la clave pública. La privada nunca va al chat, a GitHub ni a Drive.
2. Miguel agrega las filas en n8n (Data tables). En `orq_identidades`: identidad, rol, controlador, especialidades separadas por coma, clave_publica, estado `ACTIVA`, registrada_por `Miguel`. En `orq_referencias`: ref_id, tipo (`REFERENCIA`, `INSTRUCCIONES` o `RESTRICCIONES`), version, sha256, estado `APROBADA`, aprobada_por `Miguel`.
3. El encargo se firma en orden: `node control/firmar.mjs encargo --archivo solicitud.json --rol ORQUESTADOR --clave ...`, después `EJECUTOR` y al final `CONTRAPARTE`. Dura 24 horas como máximo.
4. El revisor envía `lectura` y luego `dictamen` a `http://127.0.0.1:5678/webhook/growthia-revision` como `{"mensaje": ...}`, con el encabezado `X-GrowthIA-Token` de `secrets/webhook_revision.token`. Ese token es solo suyo. El dictamen también puede ir por Drive.
5. Para liberar un método bloqueado, Miguel cambia su fila de `orq_bloqueos` a estado `LIBERADO` y liberado_por `Miguel`.

Un ejemplo completo del bloque `control` está en `control/pruebas/demo.mjs`. En Drive conviene usar un archivo `.json`: Google Docs cambia comillas y espacios, y eso invalida las firmas.

La forma recomendada de operar estos roles entre Claude y GPT está en `AUDITORIA_CRUZADA.md`.

## Revisión en GitHub
`control-q09` corre las suites en cada pull request. No sustituye la revisión: `.github/ruleset-main.json` exige además la aprobación de una cuenta distinta de la que hizo el último push. **No está aplicado.** Requiere que Andrés tenga su propia cuenta con acceso al repositorio y que Miguel lo active; antes de eso bloquearía todo cambio a `main`. GitHub no deja que el autor de un PR se apruebe a sí mismo. Los rulesets son gratuitos solo en repositorios públicos; en uno privado exigen un plan de pago ([documentación](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets)):
`gh api -X POST repos/marcogrowthia-cloud/growthia-n8n-orchestrator/rulesets --input .github/ruleset-main.json`

## Reversión
Ensayada sobre una instancia con datos: la versión anterior volvió a 20/20 y el canal del revisor quedó bloqueado.
1. Respaldar con `backup-node.ps1` (o `backup.sh`).
2. `git checkout ac45cf9` y ejecutar `bootstrap.mjs` con los mismos `--secrets`. Restaura gate, operación y registro de integridad.
3. Desactivar `GROWTHIA-REVISION-001` y `GROWTHIA-OP-CONCILIACION` en n8n. Las tablas nuevas pueden quedar: la versión anterior no las usa.

Los encargos que estén `EN_REVISION` no se entregan tras revertir. Conviene cerrarlos antes.

## Reproducir las pruebas
`tests/ejecutar_aislado.sh <carpeta>` levanta un n8n desechable y corre todo (unos 4 minutos). Los resultados de esta versión están en `evidencias/q09/`.

## Límites conocidos
1. **El propietario de n8n puede modificar tablas y workflows.** El orquestador detecta cambios en el gate y la operación, y la bitácora encadenada delata filas editadas o borradas, pero quien controle todo el servidor podría rehacer la cadena completa. El propietario también ve los resultados retenidos en el historial de ejecuciones.
2. **La bitácora no es atómica.** Dos ejecuciones simultáneas podrían bifurcarla. `verificarCadena` lo detecta. El orquestador procesa en serie.
3. **La equivalencia de errores es por texto normalizado** (sin números ni identificadores). Un mismo problema con otro mensaje cuenta como error nuevo.
4. **El gate comprueba hashes, no la calidad del juicio.** Un revisor registrado que acepte sin mirar pasa el control.
5. **La recepción de la ejecución la emite el gate**, no una firma del ejecutor como en el candidato, porque en n8n la operación la corre el propio gate.
6. **La suite MC11 original (`e098c3d2…`) no se recuperó.** No se afirma haberla ejecutado.
7. **Si el orquestador no logra leer el gate, se detiene sin procesar nada, pero no escribe una alerta en la bitácora.** Solo se ve como ejecución fallida en n8n.
8. Drive y Sheets no se probaron en esta versión: el entorno aislado no tiene la cuenta de servicio.
