import json, uuid, sys
LOG_DT = "PArIogyHOaVetNqZ"; AUTH_DT = "26m6eu3GfVoO1UoB"
CRED = {"poc": ("PEzhDghq2fUm8gKg", "GROWTHIA webhook auth poc"), "mc11": ("wfOZspuMTQn5KveL", "GROWTHIA webhook auth mc11")}
def nid(): return str(uuid.uuid4())
def webhook(name, path, cred, pos):
    return {"parameters": {"httpMethod": "POST", "path": path, "authentication": "headerAuth", "responseMode": "responseNode", "options": {}},
            "id": nid(), "name": name, "type": "n8n-nodes-base.webhook", "typeVersion": 2.2, "position": pos, "webhookId": nid(),
            "credentials": {"httpHeaderAuth": {"id": CRED[cred][0], "name": CRED[cred][1]}}}
def code(name, js, pos, err=False):
    n = {"parameters": {"jsCode": js}, "id": nid(), "name": name, "type": "n8n-nodes-base.code", "typeVersion": 2, "position": pos}
    if err: n["onError"] = "continueErrorOutput"
    return n
def iff(name, left, op, pos):
    return {"parameters": {"conditions": {"options": {"caseSensitive": True, "leftValue": "", "typeValidation": "strict", "version": 2},
            "conditions": [{"id": nid(), "leftValue": left, "rightValue": "", "operator": op}], "combinator": "and"}, "options": {}},
            "id": nid(), "name": name, "type": "n8n-nodes-base.if", "typeVersion": 2.2, "position": pos}
def dt_rl(i): return {"__rl": True, "mode": "id", "value": i}
def dt_insert(name, table, values, pos):
    return {"parameters": {"resource": "row", "operation": "insert", "dataTableId": dt_rl(table),
            "columns": {"mappingMode": "defineBelow", "value": values, "matchingColumns": [], "schema": []}, "options": {}},
            "id": nid(), "name": name, "type": "n8n-nodes-base.dataTable", "typeVersion": 1.1, "position": pos}
def dt_get(name, table, conds, pos):
    return {"parameters": {"resource": "row", "operation": "get", "dataTableId": dt_rl(table), "matchType": "allConditions",
            "filters": {"conditions": [{"keyName": k, "condition": "eq", "keyValue": v} for k, v in conds]}, "limit": 1},
            "id": nid(), "name": name, "type": "n8n-nodes-base.dataTable", "typeVersion": 1.1, "position": pos, "alwaysOutputData": True}
def dt_update(name, table, conds, values, pos):
    return {"parameters": {"resource": "row", "operation": "update", "dataTableId": dt_rl(table), "matchType": "allConditions",
            "filters": {"conditions": [{"keyName": k, "condition": "eq", "keyValue": v} for k, v in conds]},
            "columns": {"mappingMode": "defineBelow", "value": values, "matchingColumns": [], "schema": []}, "options": {}},
            "id": nid(), "name": name, "type": "n8n-nodes-base.dataTable", "typeVersion": 1.1, "position": pos}
def respond(name, code_, body, pos):
    return {"parameters": {"respondWith": "json", "responseBody": body, "options": {"responseCode": code_}},
            "id": nid(), "name": name, "type": "n8n-nodes-base.respondToWebhook", "typeVersion": 1.5, "position": pos}
def conn(pairs):
    c = {}
    for src, out, dst in pairs:
        o = c.setdefault(src, {"main": []})["main"]
        while len(o) <= out: o.append([])
        o[out].append({"node": dst, "type": "main", "index": 0})
    return c
BOOL_TRUE = {"type": "boolean", "operation": "true", "singleValue": True}
NUM_EXISTS = {"type": "number", "operation": "exists", "singleValue": True}
SETTINGS = {"executionOrder": "v1", "saveDataSuccessExecution": "all", "saveDataErrorExecution": "all", "saveManualExecutions": True, "callerPolicy": "workflowsFromSameOwner"}

JS = open(sys.argv[1]).read().split("//@@")
snip = {s.split("\n",1)[0].strip(): s.split("\n",1)[1] for s in JS if s.strip()}

# ---------- POC-001 ----------
V = "$('Validar entrada').first().json"
P = "$('Procesamiento determinista').first().json"
base = lambda st, reason, result="": {"request_id": "={{ " + V + ".request_id }}", "workflow": "GROWTHIA-POC-001", "status": st,
        "reason": reason, "result": result, "execution_id": "={{ $execution.id }}"}
n = [
 webhook("Recibir instrucción", "growthia-poc-001", "poc", [0, 300]),
 code("Validar entrada", snip["poc_validar"], [220, 300]),
 iff("¿Entrada válida?", "={{ $json.valid }}", BOOL_TRUE, [440, 300]),
 dt_insert("Registrar rechazo", LOG_DT, base("RECHAZADO", "={{ " + V + ".errors.join(' | ') }}"), [660, 520]),
 respond("Responder 400", 400, "={{ { estado: 'RECHAZADO', request_id: " + V + ".request_id, errores: " + V + ".errors, execution_id: $execution.id } }}", [880, 520]),
 dt_get("Buscar duplicado", LOG_DT, [("request_id", "={{ $json.request_id }}"), ("status", "OK")], [660, 200]),
 iff("¿Ya procesada?", "={{ $json.id }}", NUM_EXISTS, [880, 200]),
 dt_insert("Registrar duplicado", LOG_DT, base("DUPLICADO", "request_id ya procesado con éxito"), [1100, 60]),
 respond("Responder 409", 409, "={{ { estado: 'DUPLICADO', request_id: " + V + ".request_id, mensaje: 'Instrucción ya ejecutada; no se repite', execution_id: $execution.id } }}", [1320, 60]),
 code("Procesamiento determinista", snip["poc_procesar"], [1100, 300], err=True),
 dt_insert("Registrar éxito", LOG_DT, base("OK", "", "={{ JSON.stringify(" + P + ".resultado) }}"), [1320, 240]),
 respond("Responder 200", 200, "={{ { estado: 'OK', request_id: " + V + ".request_id, resultado: " + P + ".resultado, execution_id: $execution.id } }}", [1540, 240]),
 dt_insert("Registrar error", LOG_DT, base("ERROR", "={{ String($('Procesamiento determinista').first().json.error ?? 'error no especificado') }}"), [1320, 440]),
 respond("Responder 500", 500, "={{ { estado: 'ERROR', request_id: " + V + ".request_id, error: String($('Procesamiento determinista').first().json.error ?? 'error'), execution_id: $execution.id } }}", [1540, 440]),
]
c = conn([("Recibir instrucción",0,"Validar entrada"),("Validar entrada",0,"¿Entrada válida?"),
 ("¿Entrada válida?",0,"Buscar duplicado"),("¿Entrada válida?",1,"Registrar rechazo"),("Registrar rechazo",0,"Responder 400"),
 ("Buscar duplicado",0,"¿Ya procesada?"),("¿Ya procesada?",0,"Registrar duplicado"),("Registrar duplicado",0,"Responder 409"),
 ("¿Ya procesada?",1,"Procesamiento determinista"),("Procesamiento determinista",0,"Registrar éxito"),("Registrar éxito",0,"Responder 200"),
 ("Procesamiento determinista",1,"Registrar error"),("Registrar error",0,"Responder 500")])
json.dump({"name": "GROWTHIA-POC-001", "nodes": n, "connections": c, "settings": SETTINGS}, open("/home/claude/build/poc001.json","w"), ensure_ascii=False, indent=1)

# ---------- MC11 ----------
M = "$('Validar condiciones MC11').first().json"
G = "$('Gate MC11').first().json"
mbase = lambda st, reason, result="": {"request_id": "={{ " + M + ".request_id }}", "workflow": "GROWTHIA-MC11-POC-001", "status": st,
        "reason": reason, "result": result, "execution_id": "={{ $execution.id }}"}
n = [
 webhook("Recibir solicitud MC11", "growthia-mc11-poc-001", "mc11", [0, 300]),
 code("Validar condiciones MC11", snip["mc11_validar"], [220, 300]),
 dt_get("Consultar autorización", AUTH_DT, [("auth_id", "={{ $json.auth_id || '__sin_autorizacion__' }}")], [440, 300]),
 code("Gate MC11", snip["mc11_gate"], [660, 300]),
 iff("¿Operación permitida?", "={{ $json.permitido }}", BOOL_TRUE, [880, 300]),
 dt_insert("Registrar bloqueo", LOG_DT, mbase("BLOQUEADO", "={{ " + G + ".motivos.join(' | ') }}"), [1100, 480]),
 respond("Responder 403 bloqueado", 403, "={{ { estado: 'BLOQUEADO', request_id: " + M + ".request_id, motivos: " + G + ".motivos, execution_id: $execution.id } }}", [1320, 480]),
 code("Operación controlada", snip["mc11_operacion"], [1100, 200]),
 dt_update("Consumir autorización", AUTH_DT, [("auth_id", "={{ " + M + ".auth_id }}")], {"usada": True, "estado": "CONSUMIDA"}, [1320, 200]),
 dt_insert("Registrar ejecución", LOG_DT, mbase("PERMITIDO", "Todas las condiciones MC11 verificadas", "={{ JSON.stringify($('Operación controlada').first().json.resultado) }}"), [1540, 200]),
 respond("Responder 200 ejecutado", 200, "={{ { estado: 'EJECUTADO', request_id: " + M + ".request_id, resultado: $('Operación controlada').first().json.resultado, verificaciones: " + G + ".verificaciones, execution_id: $execution.id } }}", [1760, 200]),
]
c = conn([("Recibir solicitud MC11",0,"Validar condiciones MC11"),("Validar condiciones MC11",0,"Consultar autorización"),
 ("Consultar autorización",0,"Gate MC11"),("Gate MC11",0,"¿Operación permitida?"),
 ("¿Operación permitida?",0,"Operación controlada"),("¿Operación permitida?",1,"Registrar bloqueo"),("Registrar bloqueo",0,"Responder 403 bloqueado"),
 ("Operación controlada",0,"Consumir autorización"),("Consumir autorización",0,"Registrar ejecución"),("Registrar ejecución",0,"Responder 200 ejecutado")])
json.dump({"name": "GROWTHIA-MC11-POC-001", "nodes": n, "connections": c, "settings": SETTINGS}, open("/home/claude/build/mc11.json","w"), ensure_ascii=False, indent=1)
print("ok")
