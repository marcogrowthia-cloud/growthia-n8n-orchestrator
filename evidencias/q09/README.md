# Evidencias Q09 (2026-12-21)
Pruebas con datos ficticios en n8n 2.49.9 desechable. **No son casos reales, no cuentan para 3/3 ni 30/30 y no certifican Q09.** Las produjo el ejecutor técnico (Claude Code); falta el dictamen de un revisor independiente.

| Archivo | Resultado |
|---|---|
| `candidato.txt` | Candidato: hashes OK, 70/70; refuerzo 9/9; verificador canónico 22/22 |
| `nucleo.txt` | Núcleo y conciliación 35/35 |
| `gate.*` | Regresión del gate 20/20 |
| `q09.*` | Pruebas negativas, revisión, JazOne y Servia: 42/42 |
| `fase2_interrupcion.*`, `recuperacion*` | n8n reiniciado a mitad de una ejecución y recuperado |
| `evasion.*` | Evasión 10/10 |
| `github_actions.txt` | Las mismas suites en verde en GitHub Actions, commit `30f13ec` |
| `cruzada.*` | Auditoría cruzada en ambos sentidos 25/25, con opiniones sintéticas |
| `conciliacion.*` | Conciliación de JazOne con CSV sintéticos 8/8 |
| `actualizacion_conciliacion.txt`, `reversion_conciliacion.txt` | Desde `ac45cf9` a esta versión y de vuelta |
| `actualizacion.txt` | Actualización sobre una instancia con datos previos |
| `reversion*` | Vuelta a `ac45cf9`: gate anterior 20/20 y canal del revisor bloqueado |

ZIP candidato recibido: SHA-256 `040b510f2bb968dccddac80584b12e70f39b643150e66a286b0f5523a0985b18`, 29.429 bytes.
La prueba 11i falló en las primeras corridas de GitHub Actions: el orquestador consultaba n8n por `localhost` y se detenía en "Leer gate". Desde entonces la instalación Docker usa `127.0.0.1`.

Repetir: `tests/ejecutar_aislado.sh <carpeta>`.
