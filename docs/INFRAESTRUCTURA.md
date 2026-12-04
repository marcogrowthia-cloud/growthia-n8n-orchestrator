# Infraestructura permanente (presupuesto adicional $0)

| Orden | Opción | Costo | Evaluación | Decisión |
|---|---|---|---|---|
| 1 | **Docker en el PC de Miguel** | $0 | Docker Desktop es gratuito para empresas pequeñas (<250 empleados y <10 M USD). n8n queda en 127.0.0.1, sin exposición pública. Requiere que el PC esté encendido para sondear Drive. Hoy el PC no tiene Docker instalado (sí Node y Git). | **Recomendada** |
| 1b | Node en el PC (sin Docker) | $0 | Viable como respaldo: n8n requiere Node 24 y el paquete npm está desaconsejado frente a Docker. | Alternativa |
| 2 | Nube ya contratada (Supabase, Vercel) | $0 | Supabase y Vercel no ejecutan contenedores persistentes; los proyectos existentes son productivos y no se tocan. | No apta |
| 3 | Capas gratuitas (Oracle Always Free, Google Cloud e2-micro) | $0 nominal | Exigen tarjeta, IP pública y endurecimiento; e2-micro (1 GB) es justo para n8n. Contradice "no exponer públicamente n8n" en esta etapa. | Solo evaluada |
| 4 | VPS de pago (Hetzner, DigitalOcean, etc.) | ~5-10 USD/mes | Opción natural para producción 24/7 con HTTPS, pero genera gasto. | Solo evaluada |

## Por qué Drive en vez de exposición pública
ChatGPT es un cliente en la nube: para hablar directo con n8n necesitaría una URL HTTPS pública. Con Drive como buzón, n8n solo hace conexiones salientes a Google y nunca queda expuesto.

## Instalación en el PC (Windows)
```powershell
cd C:\Users\migue\growthia-n8n\deploy
.\install.ps1                       # instalación nueva
.\install.ps1 -Restore <respaldo.tgz>  # recuperación
```
La clave de cifrado queda en `secrets\encryption.key`. Sin ella los respaldos no se pueden descifrar: guárdala fuera del PC (gestor de contraseñas).
