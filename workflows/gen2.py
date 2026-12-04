import json, uuid, sys, os
OUT = sys.argv[2]
JS = open(sys.argv[1]).read().split("//@@")
S = {s.split("\n",1)[0].strip(): s.split("\n",1)[1] for s in JS if s.strip()}
F01, F02 = "1rbPW7IjfPwGFXvq6ggWWOB5STmBS-Cqx", "1kbNruKGtUoankAqFyVetmVc_-iuDtgHt"
SHEET_RES, SHEET_AUD = "1PlMgkIVsYqgnbsk6QITmdTFUL1YyWn3tdTbcdcMI3UE", "1tySxed4L47ZjUUojXxtSsH-hVetiWzD30w3f2KZgji8"
# gid real de la pestaña (la primera pestaña NO tiene gid 0 en estas hojas; verificado con exportación HTML)
GID = {SHEET_RES: "1086187967", SHEET_AUD: "2063690773"}
G = {"googleApi": {"id": "__CRED_GOOGLE_ID__", "name": "GROWTHIA Google cuenta de servicio"}}
N = {"n8nApi": {"id": "__CRED_N8N_ID__", "name": "GROWTHIA n8n API solo lectura (integridad)"}}
def nid(): return str(uuid.uuid4())
def node(name, typ, ver, params, pos, **kw):
    n = {"parameters": params, "id": nid(), "name": name, "type": typ, "typeVersion": ver, "position": pos}; n.update(kw); return n
def code(name, key, pos, **kw): return node(name, "n8n-nodes-base.code", 2, {"jsCode": S[key]}, pos, **kw)
def code_js(name, js, pos, **kw): return node(name, "n8n-nodes-base.code", 2, {"jsCode": js}, pos, **kw)
def rl(v, mode="id"): return {"__rl": True, "mode": mode, "value": v}
def conds(c): return {"conditions": [{"keyName": k, "condition": "eq", "keyValue": v} for k, v in c]}
def dt(name, op, table, pos, filt=None, values=None, **kw):
    p = {"resource": "row", "operation": op, "dataTableId": rl(table)}
    if filt is not None: p.update({"matchType": "allConditions", "filters": conds(filt)})
    if values is not None: p["columns"] = {"mappingMode": "defineBelow", "value": values, "matchingColumns": [], "schema": []}
    if op == "get": p.update({"limit": 1} if filt else {"returnAll": True})
    if op in ("insert", "update", "upsert"): p["options"] = {}
    return node(name, "n8n-nodes-base.dataTable", 1.1, p, pos, **kw)
def iff(name, left, op, pos, right=""):
    return node(name, "n8n-nodes-base.if", 2.2, {"conditions": {"options": {"caseSensitive": True, "leftValue": "", "typeValidation": "strict", "version": 2},
        "conditions": [{"id": nid(), "leftValue": left, "rightValue": right, "operator": op}], "combinator": "and"}, "options": {}}, pos)
BOOL = {"type": "boolean", "operation": "true", "singleValue": True}
STR_EQ = {"type": "string", "operation": "equals"}
def trig(name, pos): return node(name, "n8n-nodes-base.executeWorkflowTrigger", 1.3, {"inputSource": "passthrough"}, pos)
def execwf(name, wid, mode, pos, **kw):
    return node(name, "n8n-nodes-base.executeWorkflow", 1.2, {"source": "database", "workflowId": rl(wid), "mode": mode, "options": {"waitForSubWorkflow": True}}, pos, **kw)
def conn(pairs):
    c = {}
    for src, out, dst in pairs:
        o = c.setdefault(src, {"main": []})["main"]
        while len(o) <= out: o.append([])
        o[out].append({"node": dst, "type": "main", "index": 0})
    return c
BASE_SET = {"executionOrder": "v1", "saveDataSuccessExecution": "all", "saveDataErrorExecution": "all", "saveManualExecutions": True}
def save(fname, name, nodes, pairs, settings):
    json.dump({"name": name, "nodes": nodes, "connections": conn(pairs), "settings": {**BASE_SET, **settings}}, open(os.path.join(OUT, fname), "w"), ensure_ascii=False, indent=1)

# ---- OP ----
save("GROWTHIA-OP-RESUMEN-VENTAS.json", "GROWTHIA-OP-RESUMEN-VENTAS", [
  trig("Entrada", [0, 300]),
  dt("Leer solicitud", "get", "__DT_SOL__", [220, 300], filt=[("request_id", "={{ $json.id_solicitud || '__sin_id__' }}")], alwaysOutputData=True),
  code("Verificar ticket y calcular", "op_resumen", [440, 300]),
], [("Entrada", 0, "Leer solicitud"), ("Leer solicitud", 0, "Verificar ticket y calcular")],
  {"callerPolicy": "workflowsFromAList", "callerIds": "__W_GATE__"})

# ---- GATE ----
V = "$('Validar solicitud').first().json"; D = "$('Decisión MC11').first().json"
now = "={{ $now.toISO() }}"
save("GROWTHIA-MC11-GATE-002.json", "GROWTHIA-MC11-GATE-002", [
  trig("Entrada", [0, 300]),
  code("Validar solicitud", "gate_validar", [200, 300]),
  dt("Buscar solicitud previa", "get", "__DT_SOL__", [400, 300], filt=[("request_id", "={{ $json.id_solicitud || '__sin_id__' }}")], alwaysOutputData=True),
  dt("Buscar autorización", "get", "__DT_AUT__", [600, 300], filt=[("auth_id", "={{ " + V + ".auth_id || '__sin_auth__' }}")], alwaysOutputData=True, executeOnce=True),
  code("Decisión MC11", "gate_decidir", [800, 300]),
  node("Ruta", "n8n-nodes-base.switch", 3.2, {"mode": "expression", "numberOutputs": 3, "output": "={{ $json.salida }}", "options": {}}, [1000, 300]),
  dt("Reclamar solicitud", "upsert", "__DT_SOL__", [1200, 100], filt=[("request_id", "={{ " + V + ".id_solicitud }}")], values={
     "request_id": "={{ " + V + ".id_solicitud }}", "archivo_id": "={{ " + V + ".meta.archivo_id || '' }}", "hash": "={{ " + V + ".hash }}",
     "estado": "EN_PROCESO", "intentos": "={{ " + D + ".intentos }}", "canal": "={{ " + V + ".meta.canal }}", "ticket": "={{ " + D + ".ticket }}",
     "recibida": now, "actualizada": now, "motivo": "={{ " + D + ".decision }}"}),
  iff("¿Ejecución nueva?", "={{ " + D + ".decision }}", STR_EQ, [1400, 100], right="EJECUTAR"),
  dt("Consumir uso de la autorización", "update", "__DT_AUT__", [1600, 0], filt=[("auth_id", "={{ " + V + ".auth_id }}")], values={"usos": "={{ " + D + ".usos_nuevo }}"}),
  code("Preparar llamada", "gate_preparar", [1800, 100]),
  execwf("Ejecutar operación permitida", "__W_OP__", "once", [2000, 100], onError="continueErrorOutput"),
  dt("Completar solicitud", "update", "__DT_SOL__", [2200, 0], filt=[("request_id", "={{ " + V + ".id_solicitud }}")], values={
     "estado": "COMPLETADA", "resultado": "={{ JSON.stringify($json.resultado) }}", "actualizada": now, "ticket": ""}),
  dt("Marcar error", "update", "__DT_SOL__", [2200, 200], filt=[("request_id", "={{ " + V + ".id_solicitud }}")], values={
     "estado": "ERROR", "motivo": "={{ String($json.error || 'error') }}", "actualizada": now, "ticket": ""}),
  dt("Registrar rechazo", "insert", "__DT_SOL__", [1200, 400], values={
     "request_id": "={{ " + V + ".id_solicitud }}", "archivo_id": "={{ " + V + ".meta.archivo_id || '' }}", "hash": "={{ " + V + ".hash }}",
     "estado": "RECHAZADA", "intentos": 0, "canal": "={{ " + V + ".meta.canal }}", "ticket": "", "recibida": now, "actualizada": now,
     "motivo": "={{ " + D + ".motivos.join(' | ').slice(0, 1000) }}"}),
  code("Construir respuesta", "gate_respuesta", [2400, 300]),
  dt("Registrar en bitácora", "insert", "__DT_LOG2__", [2600, 300], values={
     "request_id": "={{ $json.id_solicitud || '' }}", "evento": "={{ $json.estado }}", "detalle": "={{ $json.errores.join(' | ').slice(0, 1000) }}",
     "canal": "={{ $json.evidencias.canal || '' }}", "execution_id": "={{ $execution.id }}"}),
  code_js("Devolver", "return [{ json: $('Construir respuesta').first().json }];", [2800, 300]),
], [("Entrada",0,"Validar solicitud"),("Validar solicitud",0,"Buscar solicitud previa"),("Buscar solicitud previa",0,"Buscar autorización"),
    ("Buscar autorización",0,"Decisión MC11"),("Decisión MC11",0,"Ruta"),
    ("Ruta",0,"Reclamar solicitud"),("Ruta",1,"Registrar rechazo"),("Ruta",2,"Construir respuesta"),
    ("Reclamar solicitud",0,"¿Ejecución nueva?"),("¿Ejecución nueva?",0,"Consumir uso de la autorización"),("¿Ejecución nueva?",1,"Preparar llamada"),
    ("Consumir uso de la autorización",0,"Preparar llamada"),("Preparar llamada",0,"Ejecutar operación permitida"),
    ("Ejecutar operación permitida",0,"Completar solicitud"),("Ejecutar operación permitida",1,"Marcar error"),
    ("Completar solicitud",0,"Construir respuesta"),("Marcar error",0,"Construir respuesta"),("Registrar rechazo",0,"Construir respuesta"),
    ("Construir respuesta",0,"Registrar en bitácora"),("Registrar en bitácora",0,"Devolver")],
  {"callerPolicy": "workflowsFromAList", "callerIds": "__W_CALLERS__"})

# ---- ORCHESTRATOR ----
def gd(name, params, pos, **kw): return node(name, "n8n-nodes-base.googleDrive", 3, {"authentication": "serviceAccount", **params}, pos, credentials=G, **kw)
def gs(name, sheet, pos): return node(name, "n8n-nodes-base.googleSheets", 4.7, {"authentication": "serviceAccount", "resource": "sheet", "operation": "append",
    "documentId": rl(sheet), "sheetName": rl(GID[sheet]), "columns": {"mappingMode": "autoMapInputData", "value": {}, "schema": []}, "options": {"handlingExtraData": "ignoreIt"}}, pos, credentials=G, retryOnFail=True, maxTries=3, waitBetweenTries=3000)
def n8nget(name, wid, pos): return node(name, "n8n-nodes-base.n8n", 1, {"resource": "workflow", "operation": "get", "workflowId": rl(wid), "requestOptions": {}}, pos, credentials=N)
AUD = lambda ev, rid, aid, det: "return " + "$input.all().map((i) => ({ json: { fecha: new Date().toISOString(), evento: " + ev + ", id_solicitud: " + rid + ", archivo_id: " + aid + ", detalle: " + det + ", execution_id: String($execution.id) } }));"
save("GROWTHIA-ORCHESTRATOR-001.json", "GROWTHIA-ORCHESTRATOR-001", [
  node("Sondeo programado", "n8n-nodes-base.scheduleTrigger", 1.2, {"rule": {"interval": [{"field": "minutes", "minutesInterval": 2}]}}, [0, 300]),
  n8nget("Leer gate", "__W_GATE__", [200, 300]),
  n8nget("Leer operación", "__W_OP__", [400, 300]),
  dt("Leer versiones aprobadas", "get", "__DT_INT__", [600, 300], executeOnce=True),
  code("Verificar integridad", "orq_integridad", [800, 300]),
  iff("¿Integridad OK?", "={{ $json.integridad_ok }}", BOOL, [1000, 300]),
  dt("Bitácora alerta", "insert", "__DT_LOG2__", [1200, 520], values={"request_id": "", "evento": "INTEGRIDAD_FALLIDA", "detalle": "={{ $json.fallas.join(' | ') }}", "canal": "orquestador", "execution_id": "={{ $execution.id }}"}),
  code_js("Fila alerta", AUD("'INTEGRIDAD_FALLIDA'", "''", "''", "$('Verificar integridad').first().json.fallas.join(' | ')"), [1400, 520]),
  gs("Auditar alerta", SHEET_AUD, [1600, 520]),
  gd("Buscar solicitudes", {"resource": "fileFolder", "operation": "search", "searchMethod": "query",
     "queryString": f"('{F01}' in parents or '{F02}' in parents) and trashed = false and mimeType != 'application/vnd.google-apps.folder'",
     "returnAll": False, "limit": 10, "filter": {}, "options": {"fields": ["*"]}}, [1200, 200]),
  code("Preparar metadatos", "orq_meta", [1400, 200]),
  gd("Descargar", {"resource": "file", "operation": "download", "fileId": rl("={{ $json.meta.archivo_id }}"),
     "options": {"googleFileConversion": {"conversion": {"docsToFormat": "text/plain"}}}}, [1600, 200], onError="continueRegularOutput"),
  node("Leer texto", "n8n-nodes-base.extractFromFile", 1.2, {"operation": "text", "destinationKey": "texto", "options": {}}, [1800, 200], onError="continueRegularOutput"),
  code("Parsear solicitud", "orq_parsear", [2000, 200]),
  gd("Mover a EN_PROCESO", {"resource": "file", "operation": "move", "fileId": rl("={{ $json.meta.archivo_id }}"), "driveId": rl("My Drive", "list"), "folderId": rl(F02)}, [2200, 200]),
  code_js("Recuperar carga", "return $('Parsear solicitud').all().map((i) => ({ json: i.json }));", [2400, 200]),
  execwf("Ejecutar gate MC11", "__W_GATE__", "each", [2600, 200], onError="continueRegularOutput"),
  code("Preparar registro", "orq_preparar_registro", [2800, 200]),
  iff("¿Finalizar?", "={{ $json.finalizar }}", BOOL, [3000, 200]),
  gd("Mover a destino", {"resource": "file", "operation": "move", "fileId": rl("={{ $json.archivo_id }}"), "driveId": rl("My Drive", "list"), "folderId": rl("={{ $json.destino }}")}, [3200, 200]),
  code_js("Filas de resultado", "return $('¿Finalizar?').all().map((i) => ({ json: i.json.fila }));", [3400, 200]),
  gs("Anotar resultado", SHEET_RES, [3600, 200]),
  code_js("Filas de auditoría", "return $('Filas de resultado').all().map((i) => ({ json: { fecha: new Date().toISOString(), evento: 'FINALIZADA_' + i.json.estado_final, id_solicitud: i.json.id_solicitud, archivo_id: i.json.archivo_solicitud, detalle: i.json.errores || 'sin errores', execution_id: String($execution.id) } }));", [3800, 200]),
  gs("Anotar auditoría", SHEET_AUD, [4000, 200]),
], [("Sondeo programado",0,"Leer gate"),("Leer gate",0,"Leer operación"),("Leer operación",0,"Leer versiones aprobadas"),("Leer versiones aprobadas",0,"Verificar integridad"),
    ("Verificar integridad",0,"¿Integridad OK?"),("¿Integridad OK?",0,"Buscar solicitudes"),("¿Integridad OK?",1,"Bitácora alerta"),("Bitácora alerta",0,"Fila alerta"),("Fila alerta",0,"Auditar alerta"),
    ("Buscar solicitudes",0,"Preparar metadatos"),("Preparar metadatos",0,"Descargar"),("Descargar",0,"Leer texto"),("Leer texto",0,"Parsear solicitud"),
    ("Parsear solicitud",0,"Mover a EN_PROCESO"),("Mover a EN_PROCESO",0,"Recuperar carga"),("Recuperar carga",0,"Ejecutar gate MC11"),
    ("Ejecutar gate MC11",0,"Preparar registro"),("Preparar registro",0,"¿Finalizar?"),("¿Finalizar?",0,"Mover a destino"),("Mover a destino",0,"Filas de resultado"),
    ("Filas de resultado",0,"Anotar resultado"),("Anotar resultado",0,"Filas de auditoría"),("Filas de auditoría",0,"Anotar auditoría")],
  {"callerPolicy": "none"})

# ---- Canal de pruebas local (webhook autenticado, solo 127.0.0.1) ----
save("GROWTHIA-ORQ-PRUEBAS-LOCAL.json", "GROWTHIA-ORQ-PRUEBAS-LOCAL", [
  node("Recibir prueba", "n8n-nodes-base.webhook", 2.2, {"httpMethod": "POST", "path": "growthia-orq-pruebas", "authentication": "headerAuth", "responseMode": "responseNode", "options": {}}, [0, 300],
       webhookId=nid(), credentials={"httpHeaderAuth": {"id": "__CRED_HARNESS_ID__", "name": "GROWTHIA webhook pruebas orquestador"}}),
  code_js("Armar entrada", "const b = $input.first().json.body || {};\nreturn [{ json: { solicitud: b.solicitud ?? null, error_parseo: null, meta: { canal: 'prueba_local', archivo_id: null } } }];", [220, 300]),
  execwf("Ejecutar gate MC11", "__W_GATE__", "once", [440, 300], onError="continueRegularOutput"),
  node("Responder", "n8n-nodes-base.respondToWebhook", 1.5, {"respondWith": "json", "responseBody": "={{ $json }}", "options": {"responseCode": 200}}, [660, 300]),
], [("Recibir prueba",0,"Armar entrada"),("Armar entrada",0,"Ejecutar gate MC11"),("Ejecutar gate MC11",0,"Responder")], {"callerPolicy": "none"})
print("ok")
