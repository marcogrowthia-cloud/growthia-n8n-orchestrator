import sys, json, datetime; sys.path.insert(0,'/home/claude/build')
from mcp_client import rpc, tool
rpc("initialize", {"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"claude-code-poc","version":"1"}}); rpc("notifications/initialized", notify=True)
def show(label, res, n=700):
    e, txt, sc = res; print(f"### {label}\nisError={e}\n{txt[:n]}\n"); return res
POC, MC11 = "LiktWKnHwtSCRe3A", "IC0a1N5iGMiVNpLh"
show("1 Consultar workflows (search_workflows)", tool("search_workflows", {"query": "GROWTHIA"}))
show("2 Consultar detalle (get_workflow_details, detailLevel=execution)", tool("get_workflow_details", {"workflowId": POC, "detailLevel": "execution"}), 900)
rid = "MCP-" + datetime.datetime.now().strftime("%H%M%S")
r = show("3 Ejecutar workflow (execute_workflow, production, webhook)", tool("execute_workflow", {"workflowId": POC, "executionMode": "production", "triggerNodeName": "Recibir instrucción",
   "inputs": {"webhookData": {"method": "POST", "body": {"request_id": rid, "tarea": "resumen_ventas", "moneda": "USD", "items": [{"sku": "Z-9", "cantidad": 2, "precio_unitario": 12.5}]}}}}))
import re, time; m = re.search(r'"executionId"\s*:\s*"?(\d+)', r[1]); ex = m.group(1) if m else None
time.sleep(3)
if ex: show("4 Consultar resultado (get_workflow_execution, nodo Procesamiento determinista)", tool("get_workflow_execution", {"workflowId": POC, "executionId": ex, "includeData": True, "nodeNames": ["Procesamiento determinista"]}), 1200)
show("5 Supervisar ejecuciones (search_workflow_executions)", tool("search_workflow_executions", {"workflowId": MC11, "limit": 3}), 600)
show("6 Revisar errores (search_workflow_executions status=error)", tool("search_workflow_executions", {"status": ["error", "crashed"], "limit": 5}), 400)
