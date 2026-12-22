import json, uuid, sys, os, re
OUT = sys.argv[2]
JS = open(sys.argv[1]).read().split("//@@")
S = {s.split("\n",1)[0].strip(): s.split("\n",1)[1] for s in JS if s.strip()}
# Núcleo Q09: se incrusta tal cual (mismo código que prueban control/pruebas) en los fragmentos marcados con "+nucleo"
CTL = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "control")
_canon = open(os.path.join(CTL, "candidato-q09", "gate_original.mjs"), encoding="utf-8").read()
_canon = _canon[_canon.index("const campos ="):_canon.index("function selfTest()")]
_nuc = open(os.path.join(CTL, "nucleo.mjs"), encoding="utf-8").read()
_nuc = _nuc[_nuc.index("//@@inicio") + len("//@@inicio"):_nuc.index("//@@fin")]
_exp = re.findall(r"^export (?:const|function) (\w+)", _nuc, re.M)
NUCLEO = ("// ---- Núcleo Q09 generado desde control/nucleo.mjs: no editar aquí ----\nconst Q09 = (() => {\nconst crypto = require('crypto');\n"
          + re.sub(r"^export ", "", _canon + _nuc, flags=re.M) + "\nreturn { " + ", ".join(_exp) + " };\n})();\n// ---- fin núcleo Q09 ----\n")
_con = open(os.path.join(CTL, "conciliacion.mjs"), encoding="utf-8").read()
_con = _con[_con.index("//@@inicio") + len("//@@inicio"):_con.index("//@@fin")]
CONCILIACION = ("// ---- Generado desde control/conciliacion.mjs: no editar aquí ----\nconst Conciliacion = (() => {" + re.sub(r"^export ", "", _con, flags=re.M)
                + "return { validarConciliacion, conciliar };\n})();\n// ---- fin conciliación ----\n")
S = {k.split(" +")[0]: (NUCLEO if "+nucleo" in k else "") + (CONCILIACION if "+conciliacion" in k else "") + v for k, v in S.items()}
F01, F02 = "1rbPW7IjfPwGFXvq6ggWWOB5STmBS-Cqx", "1kbNruKGtUoankAqFyVetmVc_-iuDtgHt"
SHEET_RES, SHEET_AUD = "1PlMgkIVsYqgnbsk6QITmdTFUL1YyWn3tdTbcdcMI3UE", "1tySxed4L47ZjUUojXxtSsH-hVetiWzD30w3f2KZgji8"
# gid real de la pestaña (la primera pestaña NO tiene gid 0 en estas hojas; verificado con exportación HTML)
GID = {SHEET_RES: "1086187967", SHEET_AUD: "2063690773"}
G = {"googleApi": {"id": "__CRED_GOOGLE_ID__", "name": "GROWTHIA Google cuenta de servicio"}}
N = {"n8nApi": {"id": "__CRED_N8N_ID__", "name": "GROWTHIA n8n API solo lectura (integridad)"}}
_n = 0
def nid():  # ids deterministas: regenerar sin cambios produce archivos idénticos (lo comprueba CI)
    global _n; _n += 1
    return str(uuid.uuid5(uuid.NAMESPACE_URL, f"growthia-n8n-orchestrator/{_n}"))
def node(name, typ, ver, params, pos, **kw):
    n = {"parameters": params, "id": nid(), "name": name, "type": typ, "typeVersion": ver, "position": pos}; n.update(kw); return n
def code(name, key, pos, **kw): return node(name, "n8n-nodes-base.code", 2, {"jsCode": S[key]}, pos, **kw)
def code_js(name, js, pos, **kw): return node(name, "n8n-nodes-base.code", 2, {"jsCode": js}, pos, **kw)
def rl(v, mode="id"): return {"__rl": True, "mode": mode, "value": v}
def conds(c): return {"conditions": [{"keyName": k, "condition": "eq", "keyValue": v} for k, v in c]}
def leer(name, table, pos, filt=None):  # todas las filas (del filtro), una sola vez, sin cortar el flujo si no hay
    return dt(name, "get", table, pos, filt=filt, todas=True, alwaysOutputData=True, executeOnce=True)
def ultimo(name, pos):  # último eslabón de la bitácora encadenada
    n = dt(name, "get", "__DT_LED__", pos, filt=None, alwaysOutputData=True, executeOnce=True)
    n["parameters"].pop("returnAll"); n["parameters"].update({"returnAll": False, "limit": 1, "orderBy": True, "orderByColumn": "seq", "orderByDirection": "DESC"}); return n
ESL = ["seq", "request_id", "transicion", "actor", "sesion", "datos_hash", "previo", "execution_id", "fecha", "hash"]
def anotar(name, pos): return dt(name, "insert", "__DT_LED__", pos, values={k: "={{ $json." + k + " }}" for k in ESL})
def dt(name, op, table, pos, filt=None, values=None, todas=False, **kw):
    p = {"resource": "row", "operation": op, "dataTableId": rl(table)}
    if filt is not None: p.update({"matchType": "allConditions", "filters": conds(filt)})
    if values is not None: p["columns"] = {"mappingMode": "defineBelow", "value": values, "matchingColumns": [], "schema": []}
    if op == "get": p.update({"limit": 1} if filt and not todas else {"returnAll": True})
    if op in ("insert", "update", "upsert"): p["options"] = {}
    return node(name, "n8n-nodes-base.dataTable", 1.1, p, pos, **kw)
def iff(name, left, op, pos, right=""):
    return node(name, "n8n-nodes-base.if", 2.2, {"conditions": {"options": {"caseSensitive": True, "leftValue": "", "typeValidation": "strict", "version": 2},
        "conditions": [{"id": nid(), "leftValue": left, "rightValue": right, "operator": op}], "combinator": "and"}, "options": {}}, pos)
def cadena(*n): return [(a, 0, b) for a, b in zip(n, n[1:])]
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

save("GROWTHIA-OP-CONCILIACION.json", "GROWTHIA-OP-CONCILIACION", [
  trig("Entrada", [0, 300]),
  dt("Leer solicitud", "get", "__DT_SOL__", [220, 300], filt=[("request_id", "={{ $json.id_solicitud || '__sin_id__' }}")], alwaysOutputData=True),
  code("Verificar ticket y conciliar", "op_conciliacion", [440, 300]),
], cadena("Entrada", "Leer solicitud", "Verificar ticket y conciliar"), {"callerPolicy": "workflowsFromAList", "callerIds": "__W_GATE__"})

# ---- GATE ----
V = "$('Validar solicitud').first().json"; D = "$('Decisión MC11').first().json"
now = "={{ $now.toISO() }}"
RV = "$('Validar revisión').first().json"; RD = "$('Decisión PRE_DELIVERY').first().json"
RID = [("request_id", "={{ " + RV + ".id_solicitud }}")]
BLO = ["clave", "huella_error", "cuenta", "estado", "ultimo_error", "proyecto", "workflow", "ultima_solicitud"]
def bitacora(name, src, pos):
    R = "$('" + src + "').first().json"
    return dt(name, "insert", "__DT_LOG2__", pos, values={"request_id": "={{ " + R + ".id_solicitud || '' }}", "evento": "={{ " + R + ".estado }}", "detalle": "={{ " + R + ".errores.join(' | ').slice(0, 1000) }}",
        "canal": "={{ " + R + ".evidencias.canal || '' }}", "execution_id": "={{ $execution.id }}"})
save("GROWTHIA-MC11-GATE-002.json", "GROWTHIA-MC11-GATE-002", [
  trig("Entrada", [0, 300]),
  iff("¿Mensaje de revisión?", "={{ ['LECTURA_REVISION', 'DICTAMEN'].includes(($json.solicitud || {}).tipo) }}", BOOL, [100, 300]),
  code("Validar solicitud", "gate_validar", [200, 300]),
  dt("Buscar solicitud previa", "get", "__DT_SOL__", [400, 300], filt=[("request_id", "={{ $json.id_solicitud || '__sin_id__' }}")], alwaysOutputData=True),
  dt("Buscar autorización", "get", "__DT_AUT__", [600, 300], filt=[("auth_id", "={{ " + V + ".auth_id || '__sin_auth__' }}")], alwaysOutputData=True, executeOnce=True),
  leer("Leer identidades", "__DT_IDE__", [800, 300]),
  leer("Leer referencias", "__DT_REF__", [1000, 300]),
  leer("Leer bloqueos", "__DT_BLO__", [1200, 300], filt=[("proyecto", "={{ (" + V + ".solicitud || {}).proyecto || '__sin_proyecto__' }}"), ("workflow", "={{ " + V + ".workflow || '__sin_workflow__' }}")]),
  code("Decisión MC11", "gate_decidir", [1400, 300]),
  node("Ruta", "n8n-nodes-base.switch", 3.2, {"mode": "expression", "numberOutputs": 4, "output": "={{ $json.salida }}", "options": {}}, [1600, 300]),
  # PRE_EXEC GO: se anota y se custodia el encargo antes de ejecutar
  ultimo("Último eslabón (PRE_EXEC)", [1800, 0]),
  code("Eslabón PRE_EXEC", "gate_eslabon_pre", [2000, 0]),
  anotar("Anotar PRE_EXEC", [2200, 0]),
  dt("Reclamar solicitud", "upsert", "__DT_SOL__", [2400, 0], filt=[("request_id", "={{ " + V + ".id_solicitud }}")], values={
     "request_id": "={{ " + V + ".id_solicitud }}", "archivo_id": "={{ " + V + ".meta.archivo_id || '' }}", "hash": "={{ " + V + ".hash }}",
     "estado": "EN_PROCESO", "intentos": "={{ " + D + ".intentos }}", "canal": "={{ " + V + ".meta.canal }}", "ticket": "={{ " + D + ".ticket }}",
     "recibida": now, "actualizada": now, "motivo": "={{ " + D + ".decision }}"}),
  dt("Custodiar encargo", "upsert", "__DT_CTL__", [2600, 0], filt=[("request_id", "={{ " + V + ".id_solicitud }}")], values={
     "request_id": "={{ " + V + ".id_solicitud }}", **{k: "={{ " + D + ".encargo." + k + " }}" for k in ["encargo_hash", "solicitud_json", "huella_revisor", "orquestador", "ejecutor", "contraparte", "revisor", "clase"]},
     "resultado_hash": "", "acuse": "", "lectura_emitida": "", "dictamen_json": ""}),
  iff("¿Ejecución nueva?", "={{ " + D + ".decision }}", STR_EQ, [2800, 0], right="EJECUTAR"),
  dt("Consumir uso de la autorización", "update", "__DT_AUT__", [3000, -100], filt=[("auth_id", "={{ " + V + ".auth_id }}")], values={"usos": "={{ " + D + ".usos_nuevo }}"}),
  code("Preparar llamada", "gate_preparar", [3200, 0]),
  iff("¿Conciliación?", "={{ $json.workflow }}", STR_EQ, [3300, 0], right="conciliacion_cobros"),
  execwf("Ejecutar conciliación", "__W_CONC__", "once", [3400, 200], onError="continueErrorOutput"),
  execwf("Ejecutar operación permitida", "__W_OP__", "once", [3400, 0], onError="continueErrorOutput"),
  # Resultado retenido: EN_REVISION no es entrega
  code("Retener resultado", "gate_retener", [3600, -100]),
  dt("Custodiar hash del resultado", "update", "__DT_CTL__", [3800, -100], filt=[("request_id", "={{ " + V + ".id_solicitud }}")], values={"resultado_hash": "={{ $('Retener resultado').first().json.resultado_hash }}"}),
  dt("Completar solicitud", "update", "__DT_SOL__", [4000, -100], filt=[("request_id", "={{ " + V + ".id_solicitud }}")], values={
     "estado": "EN_REVISION", "resultado": "={{ $('Retener resultado').first().json.resultado }}", "actualizada": now, "ticket": ""}),
  code("Clasificar fallo", "gate_fallo", [3600, 100]),
  dt("Registrar fallo", "upsert", "__DT_BLO__", [3800, 100], filt=[("clave", "={{ $json.clave }}")], values={**{k: "={{ $json." + k + " }}" for k in BLO}, "actualizada": now, "liberado_por": ""}),
  dt("Marcar error", "update", "__DT_SOL__", [4000, 100], filt=[("request_id", "={{ " + V + ".id_solicitud }}")], values={
     "estado": "ERROR", "motivo": "={{ $('Clasificar fallo').first().json.mensaje.slice(0, 1000) }}", "actualizada": now, "ticket": ""}),
  dt("Registrar rechazo", "insert", "__DT_SOL__", [1800, 300], values={
     "request_id": "={{ " + V + ".id_solicitud }}", "archivo_id": "={{ " + V + ".meta.archivo_id || '' }}", "hash": "={{ " + V + ".hash }}",
     "estado": "RECHAZADA", "intentos": 0, "canal": "={{ " + V + ".meta.canal }}", "ticket": "", "recibida": now, "actualizada": now,
     "motivo": "={{ " + D + ".motivos.join(' | ').slice(0, 1000) }}"}),
  dt("Cerrar recuperación denegada", "update", "__DT_SOL__", [1800, 500], filt=[("request_id", "={{ " + V + ".id_solicitud }}")], values={
     "estado": "RECHAZADA", "motivo": "={{ " + D + ".motivos.join(' | ').slice(0, 1000) }}", "actualizada": now, "ticket": ""}),
  code("Construir respuesta", "gate_respuesta", [4200, 300]),
  ultimo("Último eslabón (final)", [4400, 300]),
  code("Eslabón final", "gate_eslabon_fin", [4600, 300]),
  anotar("Anotar final", [4800, 300]),
  bitacora("Registrar en bitácora", "Construir respuesta", [5000, 300]),
  code_js("Devolver", "return [{ json: $('Construir respuesta').first().json }];", [5200, 300]),
  # ---- Revisión y PRE_DELIVERY ----
  code("Validar revisión", "rev_validar", [200, 900]),
  leer("Leer solicitud en revisión", "__DT_SOL__", [400, 900], filt=[("request_id", "={{ $json.id_solicitud || '__sin_id__' }}")]),
  leer("Leer encargo", "__DT_CTL__", [600, 900], filt=[("request_id", "={{ " + RV + ".id_solicitud || '__sin_id__' }}")]),
  leer("Leer identidades (revisión)", "__DT_IDE__", [800, 900]),
  leer("Leer referencias (revisión)", "__DT_REF__", [1000, 900]),
  leer("Leer bloqueos (revisión)", "__DT_BLO__", [1200, 900]),
  code("Decisión PRE_DELIVERY", "rev_decidir", [1400, 900]),
  ultimo("Último eslabón (revisión)", [1600, 900]),
  code("Eslabón revisión", "rev_eslabon", [1800, 900]),
  anotar("Anotar revisión", [2000, 900]),
  node("Ruta revisión", "n8n-nodes-base.switch", 3.2, {"mode": "expression", "numberOutputs": 4, "output": "={{ " + RD + ".salida }}", "options": {}}, [2200, 900]),
  dt("Guardar acuse de lectura", "update", "__DT_CTL__", [2400, 700], filt=RID, values={"acuse": "={{ " + RD + ".acuse }}", "lectura_emitida": "={{ " + RV + ".mensaje.emitido }}"}),
  dt("Cerrar encargo entregado", "update", "__DT_CTL__", [2400, 850], filt=RID, values={"acuse": "", "dictamen_json": "={{ JSON.stringify(" + RV + ".mensaje) }}"}),
  dt("Marcar ENTREGADA", "update", "__DT_SOL__", [2600, 850], filt=RID, values={"estado": "ENTREGADA", "actualizada": now}),
  dt("Resolver fallos previos", "update", "__DT_BLO__", [2800, 850], filt=[("proyecto", "={{ " + RD + ".proyecto }}"), ("workflow", "={{ " + RD + ".workflow }}"), ("estado", "ABIERTO")], values={"estado": "RESUELTO", "actualizada": now}, alwaysOutputData=True),
  dt("Cerrar encargo rechazado", "update", "__DT_CTL__", [2400, 1000], filt=RID, values={"acuse": "", "dictamen_json": "={{ JSON.stringify(" + RV + ".mensaje) }}"}),
  dt("Marcar RECHAZADA_REVISION", "update", "__DT_SOL__", [2600, 1000], filt=RID, values={"estado": "RECHAZADA_REVISION", "motivo": "={{ " + RV + ".mensaje.motivo.slice(0, 1000) }}", "actualizada": now}),
  dt("Registrar rechazo del revisor", "upsert", "__DT_BLO__", [2800, 1000], filt=[("clave", "={{ " + RD + ".fallo.clave }}")], values={
     **{k: "={{ " + RD + ".fallo." + k + " }}" for k in BLO[:5]}, "proyecto": "={{ " + RD + ".proyecto }}", "workflow": "={{ " + RD + ".workflow }}", "ultima_solicitud": "={{ " + RD + ".id_solicitud }}", "actualizada": now, "liberado_por": ""}),
  code("Construir respuesta de revisión", "rev_respuesta", [3000, 900], executeOnce=True),
  bitacora("Registrar revisión en bitácora", "Construir respuesta de revisión", [3200, 900]),
  code_js("Devolver revisión", "return [{ json: $('Construir respuesta de revisión').first().json }];", [3400, 900]),
], cadena("Entrada", "¿Mensaje de revisión?") + [("¿Mensaje de revisión?",0,"Validar revisión"),("¿Mensaje de revisión?",1,"Validar solicitud")]
  + cadena("Validar solicitud", "Buscar solicitud previa", "Buscar autorización", "Leer identidades", "Leer referencias", "Leer bloqueos", "Decisión MC11", "Ruta")
  + cadena("Ruta", "Último eslabón (PRE_EXEC)", "Eslabón PRE_EXEC", "Anotar PRE_EXEC", "Reclamar solicitud", "Custodiar encargo", "¿Ejecución nueva?", "Consumir uso de la autorización", "Preparar llamada", "¿Conciliación?", "Ejecutar conciliación",
           "Retener resultado", "Custodiar hash del resultado", "Completar solicitud", "Construir respuesta", "Último eslabón (final)", "Eslabón final", "Anotar final", "Registrar en bitácora", "Devolver")
  + [("Ruta",1,"Registrar rechazo"),("Ruta",2,"Construir respuesta"),("Ruta",3,"Cerrar recuperación denegada"),("¿Ejecución nueva?",1,"Preparar llamada"),("¿Conciliación?",1,"Ejecutar operación permitida"),("Ejecutar operación permitida",0,"Retener resultado"),("Ejecutar operación permitida",1,"Clasificar fallo"),("Ejecutar conciliación",1,"Clasificar fallo")]
  + cadena("Clasificar fallo", "Registrar fallo", "Marcar error", "Construir respuesta") + cadena("Registrar rechazo", "Construir respuesta") + cadena("Cerrar recuperación denegada", "Construir respuesta")
  + cadena("Validar revisión", "Leer solicitud en revisión", "Leer encargo", "Leer identidades (revisión)", "Leer referencias (revisión)", "Leer bloqueos (revisión)", "Decisión PRE_DELIVERY", "Último eslabón (revisión)", "Eslabón revisión", "Anotar revisión", "Ruta revisión",
           "Guardar acuse de lectura", "Construir respuesta de revisión", "Registrar revisión en bitácora", "Devolver revisión")
  + [("Ruta revisión",1,"Cerrar encargo entregado"),("Ruta revisión",2,"Cerrar encargo rechazado"),("Ruta revisión",3,"Construir respuesta de revisión")]
  + cadena("Cerrar encargo entregado", "Marcar ENTREGADA", "Resolver fallos previos", "Construir respuesta de revisión") + cadena("Cerrar encargo rechazado", "Marcar RECHAZADA_REVISION", "Registrar rechazo del revisor", "Construir respuesta de revisión"),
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
  n8nget("Leer conciliación", "__W_CONC__", [500, 300]),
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
], [("Sondeo programado",0,"Leer gate"),("Leer gate",0,"Leer operación"),("Leer operación",0,"Leer conciliación"),("Leer conciliación",0,"Leer versiones aprobadas"),("Leer versiones aprobadas",0,"Verificar integridad"),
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
# ---- Canal del revisor (Andrés): token propio, distinto del de pruebas; solo 127.0.0.1 ----
save("GROWTHIA-REVISION-001.json", "GROWTHIA-REVISION-001", [
  node("Recibir revisión", "n8n-nodes-base.webhook", 2.2, {"httpMethod": "POST", "path": "growthia-revision", "authentication": "headerAuth", "responseMode": "responseNode", "options": {}}, [0, 300],
       webhookId=nid(), credentials={"httpHeaderAuth": {"id": "__CRED_REVISION_ID__", "name": "GROWTHIA webhook revisor"}}),
  code_js("Armar entrada", "const b = $input.first().json.body || {};\nconst m = b.mensaje && typeof b.mensaje === 'object' ? b.mensaje : {};\nif (!['LECTURA_REVISION', 'DICTAMEN'].includes(m.tipo)) throw new Error('Este canal solo admite LECTURA_REVISION o DICTAMEN');\nreturn [{ json: { solicitud: m, error_parseo: null, meta: { canal: 'revision', archivo_id: null } } }];", [220, 300]),
  execwf("Ejecutar gate MC11", "__W_GATE__", "once", [440, 300], onError="continueRegularOutput"),
  node("Responder", "n8n-nodes-base.respondToWebhook", 1.5, {"respondWith": "json", "responseBody": "={{ $json }}", "options": {"responseCode": 200}}, [660, 300]),
], cadena("Recibir revisión", "Armar entrada", "Ejecutar gate MC11", "Responder"), {"callerPolicy": "none"})
print("ok")
