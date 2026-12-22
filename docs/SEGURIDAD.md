# Seguridad MC11 (Fase 2)

> Desde Q09, PRE_EXEC y PRE_DELIVERY son obligatorios: ver `CONTROL_Q09.md`, que también lista sus límites.

## Hallazgos de la Fase 1 y corrección
| Hallazgo | Corrección | Evidencia |
|---|---|---|
| MCP `execute_workflow` saltaba el token del webhook | Los controles viven dentro de n8n, no en el canal: todos los canales llaman al mismo gate `GROWTHIA-MC11-GATE-002`. La operación solo acepta llamadas del gate (`callerPolicy: workflowsFromAList`) y exige un ticket de un solo uso. MCP desactivado para todos los workflows; aunque se activara, MCP no puede ejecutar sub-workflows. | `fase2_evasion.json` (11f, 11g, 11h) |
| El token MCP por API key tenía todos los permisos (65 herramientas) | Token rotado en ambas instancias. Para clientes MCP usar OAuth con scopes mínimos: con `workflow:read` + `execution:read` el cliente ve 13 herramientas de lectura; `execute_workflow` y `update_workflow` no existen para él. | `fase2_mcp_oauth.json` |

## Separación de funciones
| Rol | Quién | Credencial | Puede |
|---|---|---|---|
| Administración | Miguel (owner n8n) | contraseña owner, solo local | Todo; los cambios a gate/operación son detectados por integridad |
| Autorización | Miguel | tabla `orq_autorizaciones` (vía bootstrap o UI) | Crear/suspender autorizaciones |
| Ejecución | Orquestador | cuenta de servicio Google (Drive/Sheets) | Leer solicitudes, mover archivos, escribir resultados |
| Supervisión | Claude / scripts | `api_operativa.key` (workflow:read/list, execution:read/list, 30 días) | Leer; recibe 403 al intentar modificar gate, crear autorizaciones o listar credenciales (11a-d) |
| Integridad | Orquestador | clave n8n de solo lectura | Comparar versiones aprobadas |

## Controles técnicos vs. procedimentales
**Técnicos (probados):** validación estricta de esquema, hash anti-manipulación, anti-duplicado, expiración, autorización humana por `auth_id` con usos y monto, registro cerrado de workflows, callerPolicy, ticket de un solo uso, recuperación tras interrupción sin doble consumo, verificación de integridad, n8n solo en 127.0.0.1, MCP desactivado, `N8N_BLOCK_ENV_ACCESS_IN_NODE`.

**Procedimentales (dependen de personas):** solo Miguel aprueba autorizaciones; la cuenta owner no se comparte; los secretos (`secrets/`) nunca van a GitHub ni al chat; respaldo periódico con `backup.sh`/`backup.ps1`.

## Riesgos residuales (MC11 no se declara completo por estos puntos)
1. **El owner siempre puede modificar los controles.** La integridad lo detecta y detiene el procesamiento (11i), pero el owner también podría alterar el orquestador o el registro de integridad. Mitigación: respaldo firmado de las versiones aprobadas fuera de n8n (GitHub) y revisión periódica.
2. **Origen en Drive no distingue al autor real.** ChatGPT, Claude y Marco actúan con la misma cuenta de Google. El control de origen solo excluye cuentas ajenas, y la prueba con una segunda cuenta queda pendiente. Mitigación futura: cuenta Google dedicada para ChatGPT.
3. **La reclamación en data tables no es atómica.** Dos ejecuciones simultáneas del mismo id podrían competir. Mitigado porque el orquestador procesa en serie y mueve el archivo antes de llamar al gate.
4. **Ruta Drive/Sheets sin probar** hasta que exista la cuenta de servicio de Google.
5. **Escritura de ChatGPT Plus en Drive sin verificar**: las fuentes oficiales son ambiguas. Solo la prueba de Marco lo confirma.
