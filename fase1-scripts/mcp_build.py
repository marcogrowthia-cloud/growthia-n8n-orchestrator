import sys, json, re, time; sys.path.insert(0,'/home/claude/build')
from mcp_client import rpc, tool
rpc("initialize", {"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"claude-code-poc","version":"1"}}); rpc("notifications/initialized", notify=True)
def show(label, res, n=600):
    e, txt, sc = res; print(f"### {label}\nisError={e}\n{txt[:n]}\n"); return res
CODE = """import { workflow, node, trigger, expr } from '@n8n/workflow-sdk';
const inicio = trigger({ type: 'n8n-nodes-base.manualTrigger', version: 1, config: { name: 'Inicio manual' } });
const calc = node({ type: 'n8n-nodes-base.set', version: 3.4, config: { name: 'Calcular', parameters: { mode: 'manual', includeOtherFields: false,
  assignments: { assignments: [ { id: 'a1', name: 'mensaje', value: 'creado por Claude Code via MCP', type: 'string' }, { id: 'a2', name: 'suma', value: expr('{{ 2 + 3 }}'), type: 'number' } ] } } } });
export default workflow('growthia-mcp-temp', 'GROWTHIA-MCP-TEMP-001').add(inicio).to(calc);
"""
show("7a Validar código (validate_workflow)", tool("validate_workflow", {"code": CODE}), 400)
r = show("7b Crear workflow (create_workflow_from_code)", tool("create_workflow_from_code", {"code": CODE, "versionName": "Prueba de creación vía MCP", "description": "Temporal: prueba de capacidades MCP"}), 500)
m = re.search(r'"workflowId"\s*:\s*"([A-Za-z0-9]+)"', r[1]) or re.search(r'"id"\s*:\s*"([A-Za-z0-9]+)"', r[1]); wid = m.group(1)
show("8 Editar workflow (update_workflow: setNodeParameter)", tool("update_workflow", {"workflowId": wid, "operations": [
    {"type": "setNodeParameter", "nodeName": "Calcular", "path": "/assignments/assignments/0/value", "value": "editado por Claude Code via MCP"}]}), 400)
r = show("9 Ejecutar en modo manual (execute_workflow manual)", tool("execute_workflow", {"workflowId": wid, "executionMode": "manual"}), 300)
m = re.search(r'"executionId"\s*:\s*"?(\d+)', r[1]); time.sleep(3)
if m: show("10 Resultado de la ejecución manual", tool("get_workflow_execution", {"workflowId": wid, "executionId": m.group(1), "includeData": True, "nodeNames": ["Calcular"]}), 700)
show("11 Historial de versiones (get_workflow_history)", tool("get_workflow_history", {"workflowId": wid}), 500)
show("12 Archivar workflow temporal (archive_workflow)", tool("archive_workflow", {"workflowId": wid}), 300)
# Seguridad: MCP ejecuta webhooks sin pasar por la autenticación del webhook; el gate MC11 debe seguir bloqueando
show("13 MC11 vía MCP con intento de omitir controles", tool("execute_workflow", {"workflowId": "IC0a1N5iGMiVNpLh", "executionMode": "production", "triggerNodeName": "Recibir solicitud MC11",
  "inputs": {"webhookData": {"method": "POST", "body": {"request_id": "MCP-BYPASS-01", "operacion": "generar_reporte_demo", "skip_validation": True, "autorizacion": {"auth_id": "AUTH-DEMO-002", "estado": "APROBADA"}}}}}), 300)
time.sleep(3)
show("14 Resultado MC11 vía MCP", tool("search_workflow_executions", {"workflowId": "IC0a1N5iGMiVNpLh", "limit": 1}), 300)
