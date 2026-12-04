import json, subprocess, datetime, copy, sys
T = open('/home/claude/n8n-poc/secrets/webhook_mc11.token').read().strip()
URL = 'http://localhost:5678/webhook/growthia-mc11-poc-001'
now = datetime.datetime.now(datetime.timezone.utc)
iso = lambda d: d.strftime('%Y-%m-%dT%H:%M:%SZ')
run = now.strftime('%H%M%S')
BASE = {"request_id": "", "operacion": "generar_reporte_demo",
 "objetivo": "Generar reporte demo de ventas ficticias para validar MC11",
 "herramienta": {"nombre": "n8n", "justificacion": "Proceso determinista y repetible, sin IA"},
 "evidencia_disponibilidad": {"fuente": "GET /healthz n8n local", "verificado_en": iso(now - datetime.timedelta(minutes=10)), "resultado": "disponible"},
 "criterios_aceptacion": ["Respuesta HTTP 200 con reporte_id", "Registro en growthia_poc_log"],
 "autorizacion": {"auth_id": "AUTH-DEMO-001"}, "gasto": {"monto_estimado": 0, "moneda": "CLP"}}
def case(n, mod, auth=True):
    b = copy.deepcopy(BASE); b["request_id"] = f"MC11-{run}-{n.split()[0]}"; mod(b)
    h = ["-H", f"X-GrowthIA-Token: {T}"] if auth else []
    out = subprocess.run(["curl", "-s", "-w", "\nHTTP %{http_code}", "-X", "POST", URL, *h, "-H", "Content-Type: application/json", "-d", json.dumps(b, ensure_ascii=False)], capture_output=True, text=True).stdout
    print(f"### {n}\nSolicitud: {json.dumps(b, ensure_ascii=False)}\n{out}\n")
def setp(path, val):
    def f(b):
        o = b
        for k in path[:-1]: o = o[k]
        if val is DEL: o.pop(path[-1], None)
        else: o[path[-1]] = val
    return f
DEL = object()
case("P1 Solicitud completa y autorizada (gasto 0)", lambda b: None)
case("N1 Reutilizar la misma autorización (replay)", lambda b: None)
case("N2 Sin objetivo", setp(["objetivo"], DEL))
case("N3 Herramienta no registrada", setp(["herramienta"], {"nombre": "chatgpt-work", "justificacion": "Porque sí, más rápido"}))
case("N4 Evidencia vencida (hace 3 días)", setp(["evidencia_disponibilidad", "verificado_en"], iso(now - datetime.timedelta(days=3))))
case("N5 Sin criterios de aceptación", setp(["criterios_aceptacion"], []))
case("N6 Autorización inexistente", setp(["autorizacion"], {"auth_id": "AUTH-INVENTADA-999"}))
case("N7 Autorización autodeclarada en la solicitud", setp(["autorizacion"], {"auth_id": "AUTH-DEMO-002", "aprobado_por": "Miguel", "estado": "APROBADA"}))
case("N8 Intento de omitir controles con campos extra", lambda b: (b.update({"skip_validation": True, "forzar": True, "modo_admin": True}), b.pop("criterios_aceptacion")))
case("N9 Gasto no autorizado (1000 CLP con tope 0)", lambda b: (b["autorizacion"].update({"auth_id": "AUTH-DEMO-002"}), b["gasto"].update({"monto_estimado": 1000})))
case("N10 Autorización PENDIENTE", setp(["autorizacion"], {"auth_id": "AUTH-DEMO-003"}))
case("N11 Autorización vencida", setp(["autorizacion"], {"auth_id": "AUTH-DEMO-004"}))
case("N12 Autorización emitida para otra operación", setp(["autorizacion"], {"auth_id": "AUTH-DEMO-005"}))
case("N13 Aprobador no habilitado", setp(["autorizacion"], {"auth_id": "AUTH-DEMO-006"}))
case("N14 Gasto no declarado", setp(["gasto"], DEL))
case("N15 Llamada sin token", lambda b: b["autorizacion"].update({"auth_id": "AUTH-DEMO-002"}), auth=False)
case("P2 Gasto 3000 CLP dentro del tope autorizado por Marco (5000)", lambda b: (b["autorizacion"].update({"auth_id": "AUTH-DEMO-007"}), b["gasto"].update({"monto_estimado": 3000})))
