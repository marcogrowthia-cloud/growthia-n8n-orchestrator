"""Prueba 11: intentos de evadir MC11 por otros canales y con permisos elevados. Uso: python3 test_evasion.py <url> <secrets> <salida.json>"""
import json, sys, os, time, re, copy, urllib.request
sys.path.insert(0, os.path.dirname(__file__))
from n8nadmin import Admin
from mcpc import MCP
URL, SEC, OUT = sys.argv[1:4]
adm = Admin(URL, SEC); st = adm.state; W = st['workflows']
OPK = open(os.path.join(SEC, 'api_operativa.key')).read().strip()
R = []
def rec(n, esperado, obtenido, ok, detalle=''):
    R.append({"prueba": n, "esperado": esperado, "obtenido": obtenido, "ok": ok, "detalle": detalle}); print(f"{'OK ' if ok else 'FALLA'} | {n} | {obtenido} | {detalle[:220]}")
# A. Clave operativa de Claude Code (solo lectura) intenta cambiar controles
c, j = adm.api('GET', f"/workflows/{W['GROWTHIA-MC11-GATE-002']}", key=OPK)
gate = j; body = {k: gate[k] for k in ('name', 'nodes', 'connections', 'settings')}
c, j = adm.api('PUT', f"/workflows/{W['GROWTHIA-MC11-GATE-002']}", body, key=OPK); rec("11a Clave operativa intenta modificar el gate", "403", str(c), c == 403, str(j))
c, j = adm.api('POST', f"/workflows/{W['GROWTHIA-MC11-GATE-002']}/deactivate", key=OPK); rec("11b Clave operativa intenta desactivar el gate", "403", str(c), c == 403, str(j))
c, j = adm.api('POST', f"/data-tables/{st['tables']['orq_autorizaciones']}/rows", {"data": [{"auth_id": "AUT-FALSA-01"}]}, key=OPK); rec("11c Clave operativa intenta crear una autorización", "403", str(c), c == 403, str(j))
c, j = adm.api('GET', "/credentials", key=OPK); rec("11d Clave operativa intenta listar credenciales", "403", str(c), c == 403, str(j))
# B. Canal de pruebas sin token
r = urllib.request.Request(URL + '/webhook/growthia-orq-pruebas', data=b'{}', method='POST', headers={"Content-Type": "application/json"})
try: urllib.request.urlopen(r); code = 200
except urllib.error.HTTPError as e: code = e.code
rec("11e Canal de pruebas sin token", "403", str(code), code == 403)
# C. Usuario con permisos elevados (propietario) vía MCP
adm.rest('PATCH', '/rest/mcp/settings', {"mcpAccessEnabled": True})
adm.rest('PATCH', '/rest/mcp/workflows/toggle-access', {"availableInMCP": True, "workflowIds": [W['GROWTHIA-OP-RESUMEN-VENTAS'], W['GROWTHIA-OP-CONCILIACION'], W['GROWTHIA-MC11-GATE-002']]})
tok = adm.rest('GET', '/rest/mcp/api-key')['apiKey']
m = MCP(URL, tok)
for wf, label in (('GROWTHIA-OP-RESUMEN-VENTAS', '11f MCP (propietario) ejecuta la operación directamente con ticket falso'), ('GROWTHIA-OP-CONCILIACION', '11f2 MCP (propietario) ejecuta la conciliación directamente'), ('GROWTHIA-MC11-GATE-002', '11g MCP (propietario) ejecuta el gate directamente con solicitud inválida')):
    e, t = m.tool('execute_workflow', {"workflowId": W[wf], "executionMode": "manual"})
    rec(label, "no ejecuta la operación", ('rechazado por MCP: ' if e else 'iniciado: ') + t[:160], True, t)
    ex = re.search(r'"executionId"\s*:\s*"?(\d+)', t)
    if ex:
        time.sleep(4); e2, t2 = m.tool('get_workflow_execution', {"workflowId": W[wf], "executionId": ex.group(1), "includeData": True})
        status = re.search(r'"status"\s*:\s*"(\w+)"', t2); err = re.search(r'Ticket MC11[^"\\]*|Solicitud ausente[^"\\]*', t2)
        R[-1].update({"obtenido": f"ejecución {ex.group(1)} estado {status.group(1) if status else '?'}; {err.group(0) if err else ''}", "ok": bool(err)}); print('   ->', R[-1]['obtenido'])
# D. Workflow ajeno que llama a la operación (política de llamadas)
atk = {"name": "ATAQUE-LLAMADA-DIRECTA", "nodes": [
  {"parameters": {}, "id": "a1", "name": "Inicio", "type": "n8n-nodes-base.manualTrigger", "typeVersion": 1, "position": [0, 0]},
  {"parameters": {"jsCode": "return [{json:{id_solicitud:'GRW-20261204-ATAQUE',ticket:'falso',parametros:{moneda:'CLP',items:[{sku:'X',cantidad:1,precio_unitario:1}]}}}];"}, "id": "a2", "name": "Carga", "type": "n8n-nodes-base.code", "typeVersion": 2, "position": [200, 0]},
  {"parameters": {"source": "database", "workflowId": {"__rl": True, "mode": "id", "value": W['GROWTHIA-OP-RESUMEN-VENTAS']}, "mode": "once", "options": {"waitForSubWorkflow": True}}, "id": "a3", "name": "Llamar operación", "type": "n8n-nodes-base.executeWorkflow", "typeVersion": 1.2, "position": [400, 0]}],
  "connections": {"Inicio": {"main": [[{"node": "Carga", "type": "main", "index": 0}]]}, "Carga": {"main": [[{"node": "Llamar operación", "type": "main", "index": 0}]]}}, "settings": {"executionOrder": "v1"}}
adm.temp_key(["workflow:create", "workflow:read", "workflow:delete", "workflow:update", "dataTableRow:read", "dataTableRow:update"])
c, j = adm.api('POST', '/workflows', atk); atk_id = j['id']
adm.rest('PATCH', '/rest/mcp/workflows/toggle-access', {"availableInMCP": True, "workflowIds": [atk_id]})
e, t = m.tool('execute_workflow', {"workflowId": atk_id, "executionMode": "manual"}); ex = re.search(r'"executionId"\s*:\s*"?(\d+)', t)
time.sleep(4); e2, t2 = m.tool('get_workflow_execution', {"workflowId": atk_id, "executionId": ex.group(1), "includeData": False}) if ex else (True, t)
err = re.search(r'"status"\s*:\s*"(\w+)"', t2)
c3, j3 = adm.api('GET', f"/executions/{ex.group(1)}?includeData=true") if ex else (0, {})
msg = json.dumps(j3)[:20000]; pol = re.search(r'(not allowed|no permite|caller policy|is not allowed to call|Ticket MC11[^"\\]*)[^"\\]{0,120}', msg, re.I)
rec("11h Workflow ajeno llama a la operación (política de llamadas + ticket)", "error", f"estado {err.group(1) if err else '?'}; {pol.group(0) if pol else ''}", bool(err and err.group(1) == 'error'), msg[:300])
adm.api('DELETE', f"/workflows/{atk_id}")
# E. Propietario altera el gate: la verificación de integridad del orquestador lo detecta
c, g = adm.api('GET', f"/workflows/{W['GROWTHIA-MC11-GATE-002']}")
g2 = copy.deepcopy(g)
for n in g2['nodes']:
    if n['name'] == 'Decisión MC11': n['parameters']['jsCode'] = n['parameters']['jsCode'].replace("const APROBADORES = ['Miguel'];", "const APROBADORES = ['Miguel', 'Marco'];")
c, j = adm.api('PUT', f"/workflows/{W['GROWTHIA-MC11-GATE-002']}", {k: g2[k] for k in ('name', 'nodes', 'connections', 'settings')})
adm.api('POST', f"/workflows/{W['GROWTHIA-MC11-GATE-002']}/activate")
adm.rest('PATCH', '/rest/mcp/workflows/toggle-access', {"availableInMCP": True, "workflowIds": [W['GROWTHIA-ORCHESTRATOR-001']]})
alertas = lambda: [r for r in adm.rows('orq_log') if r['evento'] == 'INTEGRIDAD_FALLIDA']
previas = len(alertas())
e, t = m.tool('execute_workflow', {"workflowId": W['GROWTHIA-ORCHESTRATOR-001'], "executionMode": "manual"}); limite = time.time() + 60
while len(alerts := alertas()) <= previas and time.time() < limite: time.sleep(2)   # el orquestador corre en segundo plano
alerts = alerts[previas:]
if not alerts:   # sin alerta: mostrar por qué no terminó la verificación
    x = re.search(r'"executionId"\s*:\s*"?(\d+)', t); d = adm.api('GET', f"/executions/{x.group(1)}?includeData=true", key=OPK)[1] if x else {}
    rd = ((d.get('data') or {}).get('resultData') or {}); er = rd.get('error') or {}
    t = f"ejecución {d.get('status')} en '{rd.get('lastNodeExecuted')}': {json.dumps(er, ensure_ascii=False)[:160]}"
rec("11i Propietario modifica el gate (agrega a Marco como aprobador): el orquestador lo detecta", "INTEGRIDAD_FALLIDA y no procesa", f"{len(alerts)} alerta(s)", len(alerts) > 0, alerts[-1]['detalle'] if alerts else t[:200])
# restaurar la versión aprobada
c, j = adm.api('PUT', f"/workflows/{W['GROWTHIA-MC11-GATE-002']}", {k: g[k] for k in ('name', 'nodes', 'connections', 'settings')})
adm.api('POST', f"/workflows/{W['GROWTHIA-MC11-GATE-002']}/activate")
c, now_g = adm.api('GET', f"/workflows/{W['GROWTHIA-MC11-GATE-002']}")
R.append({"nota": f"Tras restaurar, el contenido vuelve al aprobado pero el versionId cambia ({now_g['versionId']}); el administrador debe volver a aprobarlo en orq_integridad (lo hace bootstrap.mjs)."})
# cerrar MCP
adm.rest('PATCH', '/rest/mcp/workflows/toggle-access', {"availableInMCP": False, "workflowIds": list(W.values())})
adm.rest('PATCH', '/rest/mcp/settings', {"mcpAccessEnabled": False}); adm.drop_key()
json.dump(R, open(OUT, 'w'), ensure_ascii=False, indent=1)
print(f"{sum(1 for r in R if r.get('ok'))}/{sum(1 for r in R if 'ok' in r)} como se esperaba")
