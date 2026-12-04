import json, sys, urllib.request
URL = 'http://localhost:5678/mcp-server/http'
TOK = open('/home/claude/n8n-poc/secrets/mcp.token').read().strip()
sid = None; n = 0
def rpc(method, params=None, notify=False):
    global sid, n
    n += 1
    msg = {"jsonrpc": "2.0", "method": method}
    if not notify: msg["id"] = n
    if params is not None: msg["params"] = params
    h = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream", "Authorization": f"Bearer {TOK}"}
    if sid: h["Mcp-Session-Id"] = sid
    req = urllib.request.Request(URL, data=json.dumps(msg).encode(), headers=h, method="POST")
    try:
        r = urllib.request.urlopen(req, timeout=60)
    except urllib.error.HTTPError as e:
        return {"http_error": e.code, "body": e.read().decode()[:500]}
    sid = r.headers.get("Mcp-Session-Id") or sid
    body = r.read().decode()
    if not body.strip(): return None
    if body.lstrip().startswith("event:") or body.lstrip().startswith("data:"):
        datas = [l[5:].strip() for l in body.splitlines() if l.startswith("data:")]
        return json.loads(datas[-1])
    return json.loads(body)
def tool(name, args):
    r = rpc("tools/call", {"name": name, "arguments": args})
    if "result" in r:
        txt = "".join(c.get("text", "") for c in r["result"].get("content", []))
        return r["result"].get("isError", False), txt, r["result"].get("structuredContent")
    return True, json.dumps(r)[:800], None
if __name__ == "__main__":
    init = rpc("initialize", {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "claude-code-poc", "version": "1"}})
    print("initialize ->", json.dumps(init.get("result", init))[:400])
    rpc("notifications/initialized", notify=True)
    tl = rpc("tools/list")
    tools = tl["result"]["tools"]
    print(f"tools/list -> {len(tools)} herramientas")
    for t in tools: print("  -", t["name"], "| readOnly" if t.get("annotations", {}).get("readOnlyHint") else "| escritura/ejecución")
    json.dump(tools, open('/home/claude/build/evid/mcp_tools_list.json', 'w'), ensure_ascii=False, indent=1)
