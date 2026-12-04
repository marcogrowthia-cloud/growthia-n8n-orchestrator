"""Utilidades de prueba: sesión de propietario (rol humano/administrador) y clave temporal con alcance mínimo."""
import json, os, time, urllib.request, http.cookiejar
class Admin:
    def __init__(self, url, secrets):
        self.url, self.sec = url.rstrip('/'), secrets
        self.cj = http.cookiejar.CookieJar(); self.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.cj))
        self.state = json.load(open(os.path.join(secrets, 'state.json')))
        self.rest('POST', '/rest/login', {"emailOrLdapLoginId": (open(os.path.join(secrets, "owner.email")).read().strip() if os.path.exists(os.path.join(secrets, "owner.email")) else "owner@growthia.local"), "password": open(os.path.join(secrets, 'owner.pw')).read().strip()})
        self.key = None
    def _req(self, method, path, body=None, headers=None):
        h = {"Content-Type": "application/json", **(headers or {})}
        r = urllib.request.Request(self.url + path, data=json.dumps(body).encode() if body is not None else None, headers=h, method=method)
        try:
            resp = self.op.open(r, timeout=120); t = resp.read().decode(); code = resp.status
        except urllib.error.HTTPError as e:
            t = e.read().decode(); code = e.code
        try: j = json.loads(t)
        except Exception: j = t
        return code, j
    def rest(self, m, p, b=None):
        c, j = self._req(m, p, b)
        if c >= 400: raise RuntimeError(f"{m} {p} -> {c} {str(j)[:300]}")
        return j.get('data', j) if isinstance(j, dict) else j
    def temp_key(self, scopes, label='pruebas-temporal'):
        k = self.rest('POST', '/rest/api-keys', {"label": label, "scopes": scopes, "expiresAt": int(time.time()) + 3600})
        self.key = k; return k['rawApiKey']
    def drop_key(self):
        if self.key: self.rest('DELETE', f"/rest/api-keys/{self.key['id']}"); self.key = None
    def api(self, m, p, b=None, key=None):
        return self._req(m, '/api/v1' + p, b, {"X-N8N-API-KEY": key or self.key['rawApiKey']})
    def rows(self, table, limit=200):
        return self.api('GET', f"/data-tables/{self.state['tables'][table]}/rows?limit={limit}")[1]['data']
    def insert(self, table, data):
        return self.api('POST', f"/data-tables/{self.state['tables'][table]}/rows", {"returnType": "count", "data": data})
