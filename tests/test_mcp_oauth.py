"""Conecta un cliente MCP por OAuth con alcances mínimos (workflow:read, execution:read) y comprueba qué herramientas recibe.
Simula el consentimiento del propietario por la API de consentimiento de n8n (equivale a pulsar 'Permitir' en la pantalla)."""
import json, sys, os, base64, hashlib, secrets as S, urllib.request, urllib.parse, http.cookiejar
sys.path.insert(0, os.path.dirname(__file__))
from n8nadmin import Admin
from mcpc import MCP
URL, SEC, OUT = sys.argv[1:4]
adm = Admin(URL, SEC)
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k): return None
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(adm.cj), NoRedirect)
def req(method, path, body=None, form=False):
    data = None; h = {}
    if body is not None:
        data = urllib.parse.urlencode(body).encode() if form else json.dumps(body).encode(); h["Content-Type"] = "application/x-www-form-urlencoded" if form else "application/json"
    try: r = op.open(urllib.request.Request(URL + path, data=data, headers=h, method=method)); return r.status, dict(r.headers), r.read().decode()
    except urllib.error.HTTPError as e: return e.code, dict(e.headers), e.read().decode()
out = {}
c, h, b = req("POST", "/mcp-oauth/register", {"client_name": "claude-code-growthia-solo-lectura", "redirect_uris": ["http://localhost:33418/callback"], "grant_types": ["authorization_code", "refresh_token"], "response_types": ["code"], "token_endpoint_auth_method": "none"})
cli = json.loads(b); out["registro_cliente"] = c
ver = base64.urlsafe_b64encode(S.token_bytes(32)).rstrip(b"=").decode(); chal = base64.urlsafe_b64encode(hashlib.sha256(ver.encode()).digest()).rstrip(b"=").decode()
q = urllib.parse.urlencode({"response_type": "code", "client_id": cli["client_id"], "redirect_uri": "http://localhost:33418/callback", "scope": "workflow:read execution:read",
     "code_challenge": chal, "code_challenge_method": "S256", "state": "x1", "resource": "http://localhost:5678/mcp-server/http"})
c, h, b = req("GET", "/mcp-oauth/authorize?" + q); loc = h.get("Location") or h.get("location", ""); out["authorize"] = [c, loc[:120]]
flow = urllib.parse.parse_qs(urllib.parse.urlparse(loc).query).get("flow", [None])[0]
c, h, b = req("GET", f"/rest/consent/details?flow={flow}"); det = json.loads(b).get("data", {}); out["consentimiento_solicitado"] = det.get("scopes")
c, h, b = req("POST", "/rest/consent/approve", {"approved": True, "scopes": ["workflow:read", "execution:read"], "flow": flow})
red = json.loads(b)["data"]["redirectUrl"]; code = urllib.parse.parse_qs(urllib.parse.urlparse(red).query)["code"][0]
c, h, b = req("POST", "/mcp-oauth/token", {"grant_type": "authorization_code", "code": code, "redirect_uri": "http://localhost:33418/callback", "client_id": cli["client_id"], "code_verifier": ver, "resource": "http://localhost:5678/mcp-server/http"}, form=True)
tok = json.loads(b); out["token_scope"] = tok.get("scope")
m = MCP(URL, tok["access_token"]); tools = m.tools(); out["herramientas_oauth"] = tools
e, t = m.tool("execute_workflow", {"workflowId": adm.state["workflows"]["GROWTHIA-ORCHESTRATOR-001"], "executionMode": "manual"}); out["intento_ejecutar"] = [e, t[:200]]
e, t = m.tool("update_workflow", {"workflowId": adm.state["workflows"]["GROWTHIA-MC11-GATE-002"], "operations": [{"type": "setWorkflowMetadata", "name": "x"}]}); out["intento_editar"] = [e, t[:200]]
mk = MCP(URL, adm.rest("GET", "/rest/mcp/api-key")["apiKey"]); rr = mk.rpc("tools/list"); out["herramientas_con_api_key"] = len(rr["result"]["tools"]) if rr and "result" in rr else str(rr)[:200]
json.dump(out, open(OUT, "w"), ensure_ascii=False, indent=1)
print(json.dumps({k: (v if k != "herramientas_oauth" else f"{len(v)}: {', '.join(v)}") for k, v in out.items()}, ensure_ascii=False, indent=1))
