import json, urllib.request
class MCP:
    def __init__(self, url, token):
        self.url, self.tok, self.sid, self.n = url.rstrip('/') + '/mcp-server/http', token, None, 0
        self.rpc("initialize", {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "growthia-pruebas", "version": "1"}}); self.rpc("notifications/initialized", notify=True)
    def rpc(self, method, params=None, notify=False):
        self.n += 1; msg = {"jsonrpc": "2.0", "method": method, **({} if notify else {"id": self.n}), **({"params": params} if params is not None else {})}
        h = {"Content-Type": "application/json", "Accept": "application/json, text/event-stream", "Authorization": f"Bearer {self.tok}", **({"Mcp-Session-Id": self.sid} if self.sid else {})}
        try: r = urllib.request.urlopen(urllib.request.Request(self.url, data=json.dumps(msg).encode(), headers=h, method="POST"), timeout=120)
        except urllib.error.HTTPError as e: return {"http_error": e.code, "body": e.read().decode()[:300]}
        self.sid = r.headers.get("Mcp-Session-Id") or self.sid; b = r.read().decode()
        if not b.strip(): return None
        if b.lstrip().startswith(("event:", "data:")): b = [l[5:].strip() for l in b.splitlines() if l.startswith("data:")][-1]
        return json.loads(b)
    def tool(self, name, args):
        r = self.rpc("tools/call", {"name": name, "arguments": args})
        if r and "result" in r: return r["result"].get("isError", False), "".join(c.get("text", "") for c in r["result"].get("content", []))
        return True, json.dumps(r)[:500]
    def tools(self): return [t["name"] for t in self.rpc("tools/list")["result"]["tools"]]
