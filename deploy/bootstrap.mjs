#!/usr/bin/env node
// GrowthIA · Bootstrap idempotente de n8n (Fase 1 + Fase 2).
// Uso: node bootstrap.mjs --url http://localhost:5678 --secrets ./secrets --workflows ../workflows [--google-key ./secrets/google-sa.json]
// No imprime secretos. Todo secreto generado se guarda en --secrets con permisos restringidos.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, chmodSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join, resolve } from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, arr) => (v.startsWith('--') ? [...a, [v.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : '']] : a), []));
const URL_ = (args.url || 'http://localhost:5678').replace(/\/$/, '');
const SEC = resolve(args.secrets || './secrets');
const WF = resolve(args.workflows || '../workflows');
const GOOGLE_KEY = args['google-key'] || findGoogleKey();
const INTERNAL_URL = args['internal-url'] || 'http://127.0.0.1:5678'; // vista desde dentro del contenedor; no usar localhost: puede resolver a IPv6 y n8n escucha en IPv4
mkdirSync(SEC, { recursive: true });
const log = (...m) => console.log('[bootstrap]', ...m);
const secretFile = (n) => join(SEC, n);
const saveSecret = (n, v) => { writeFileSync(secretFile(n), v, { mode: 0o600 }); try { chmodSync(secretFile(n), 0o600); } catch {} };
const readSecret = (n) => (existsSync(secretFile(n)) ? readFileSync(secretFile(n), 'utf8').trim() : null);
const gen = (bytes = 24) => randomBytes(bytes).toString('hex');
function findGoogleKey() {
  if (!existsSync(SEC)) return null;
  const f = readdirSync(SEC).find((x) => x.endsWith('.json') && x !== 'state.json' && JSON.parse(readFileSync(join(SEC, x), 'utf8')).type === 'service_account');
  return f ? join(SEC, f) : null;
}

let cookie = '';
async function rest(method, path, body) {
  const r = await fetch(URL_ + path, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const sc = r.headers.getSetCookie?.() || [];
  const auth = sc.find((c) => c.startsWith('n8n-auth='));
  if (auth) cookie = auth.split(';')[0];
  const t = await r.text();
  let j; try { j = JSON.parse(t); } catch { j = t; }
  if (!r.ok) throw new Error(`${method} ${path} -> ${r.status} ${typeof j === 'string' ? j.slice(0, 200) : JSON.stringify(j).slice(0, 300)}`);
  return j?.data ?? j;
}
let apiKey = '';
async function api(method, path, body) {
  const r = await fetch(URL_ + '/api/v1' + path, { method, headers: { 'Content-Type': 'application/json', 'X-N8N-API-KEY': apiKey }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text();
  let j; try { j = JSON.parse(t); } catch { j = t; }
  if (!r.ok) throw new Error(`API ${method} ${path} -> ${r.status} ${JSON.stringify(j).slice(0, 300)}`);
  return j;
}

async function waitHealthy() {
  // En 2.49.9 /healthz responde antes de que exista la API /rest: se espera también a /rest/settings (JSON).
  for (let i = 0; i < 90; i++) {
    try {
      const r = await fetch(URL_ + '/healthz');
      if (r.ok) { const r2 = await fetch(URL_ + '/rest/settings'); if (r2.ok && (r2.headers.get('content-type') || '').includes('json')) return; }
    } catch {}
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error('n8n no respondió en /healthz y /rest/settings');
}

async function ownerLogin() {
  let pw = readSecret('owner.pw');
  const email = readSecret('owner.email') || 'owner@growthia.local';
  if (!readSecret('owner.email')) saveSecret('owner.email', email);
  if (!pw) { pw = gen(12) + 'Aa1'; saveSecret('owner.pw', pw); }
  try { await rest('POST', '/rest/owner/setup', { email, firstName: 'Owner', lastName: 'GrowthIA', password: pw }); log('propietario creado (email local ficticio)'); }
  catch (e) { if (!/400|403|404|already/i.test(e.message)) throw e; }
  for (let i = 0; ; i++) { try { await rest('POST', '/rest/login', { emailOrLdapLoginId: email, password: pw }); break; } catch (e) { if (i > 20) throw e; await new Promise((r) => setTimeout(r, 3000)); } }
}

async function createKey(label, scopes, days) {
  const lst = await rest('GET', '/rest/api-keys'); const prev = (Array.isArray(lst) ? lst : lst.items || []).filter((x) => x.label === label);
  for (const p of prev) if (label === 'bootstrap-temporal') await rest('DELETE', `/rest/api-keys/${p.id}`);
  if (prev.length && label !== 'bootstrap-temporal') label = `${label}-${Date.now()}`;
  const k = await rest('POST', '/rest/api-keys', { label, scopes, expiresAt: Math.floor(Date.now() / 1000) + days * 86400 });
  return { id: k.id, raw: k.rawApiKey };
}

const TABLES = {
  growthia_poc_log: [['request_id', 'string'], ['workflow', 'string'], ['status', 'string'], ['reason', 'string'], ['result', 'string'], ['execution_id', 'string']],
  mc11_autorizaciones: [['auth_id', 'string'], ['operacion', 'string'], ['aprobado_por', 'string'], ['monto_max', 'number'], ['expira', 'date'], ['estado', 'string'], ['usada', 'boolean']],
  orq_solicitudes: [['request_id', 'string'], ['archivo_id', 'string'], ['hash', 'string'], ['estado', 'string'], ['intentos', 'number'], ['canal', 'string'], ['ticket', 'string'], ['recibida', 'date'], ['actualizada', 'date'], ['motivo', 'string'], ['resultado', 'string']],
  orq_autorizaciones: [['auth_id', 'string'], ['proyecto', 'string'], ['workflows', 'string'], ['canales', 'string'], ['alcance', 'string'], ['monto_max', 'number'], ['moneda', 'string'], ['usos_max', 'number'], ['usos', 'number'], ['expira', 'date'], ['estado', 'string'], ['aprobado_por', 'string'], ['clase', 'string']],
  orq_integridad: [['workflow_id', 'string'], ['nombre', 'string'], ['version_id', 'string']],
  // Q09: registros que solo escribe un humano (identidades, referencias) y custodia del gate (control, bloqueos, bitácora encadenada)
  orq_identidades: [['identidad', 'string'], ['rol', 'string'], ['controlador', 'string'], ['especialidades', 'string'], ['clave_publica', 'string'], ['estado', 'string'], ['registrada_por', 'string']],
  orq_referencias: [['ref_id', 'string'], ['tipo', 'string'], ['version', 'string'], ['sha256', 'string'], ['estado', 'string'], ['aprobada_por', 'string']],
  orq_control: [['request_id', 'string'], ['encargo_hash', 'string'], ['solicitud_json', 'string'], ['huella_revisor', 'string'], ['orquestador', 'string'], ['ejecutor', 'string'], ['contraparte', 'string'], ['revisor', 'string'], ['clase', 'string'], ['resultado_hash', 'string'], ['acuse', 'string'], ['lectura_emitida', 'string'], ['dictamen_json', 'string']],
  orq_bloqueos: [['clave', 'string'], ['proyecto', 'string'], ['workflow', 'string'], ['huella_error', 'string'], ['cuenta', 'number'], ['estado', 'string'], ['ultimo_error', 'string'], ['ultima_solicitud', 'string'], ['actualizada', 'date'], ['liberado_por', 'string']],
  orq_ledger: [['seq', 'number'], ['request_id', 'string'], ['transicion', 'string'], ['actor', 'string'], ['sesion', 'string'], ['datos_hash', 'string'], ['previo', 'string'], ['execution_id', 'string'], ['fecha', 'string'], ['hash', 'string']],
  orq_log: [['request_id', 'string'], ['evento', 'string'], ['detalle', 'string'], ['canal', 'string'], ['execution_id', 'string']],
};

async function ensureTables() {
  let existing;
  for (let i = 0; i < 15 && !Array.isArray(existing); i++) { try { existing = (await api('GET', '/data-tables?limit=100')).data; } catch {} if (!Array.isArray(existing)) await new Promise((r) => setTimeout(r, 2000)); }
  if (!Array.isArray(existing)) throw new Error('API de tablas de datos no disponible');
  const ids = {};
  for (const [name, cols] of Object.entries(TABLES)) {
    const f = existing.find((t) => t.name === name);
    ids[name] = f ? f.id : (await api('POST', '/data-tables', { name, columns: cols.map(([n, type]) => ({ name: n, type })) })).id;
    // Instalaciones anteriores: añade las columnas que falten (p. ej. clase, sin la cual nada puede contar como caso real)
    if (f) { const hay = new Set((await api('GET', `/data-tables/${f.id}/columns`)).map((c) => c.name)); for (const [n, type] of cols) if (!hay.has(n)) { await api('POST', `/data-tables/${f.id}/columns`, { name: n, type }); log(`columna ${name}.${n} añadida`); } }
  }
  return ids;
}

async function ensureCredential(name, type, data) {
  const list = await rest('GET', '/rest/credentials');
  const f = list.find((c) => c.name === name && c.type === type);
  if (f) return f.id;
  return (await rest('POST', '/rest/credentials', { name, type, data })).id;
}

function template(file, map) {
  let s = readFileSync(file, 'utf8');
  for (const [k, v] of Object.entries(map)) s = s.split(k).join(v);
  const left = s.match(/__[A-Z0-9_]+__/g);
  return { obj: JSON.parse(s), pending: left ? [...new Set(left)] : [] };
}

async function upsertWorkflow(wf, existing) {
  const f = existing.find((w) => w.name === wf.name);
  const body = { name: wf.name, nodes: wf.nodes, connections: wf.connections, settings: wf.settings };
  if (f) { await api('PUT', `/workflows/${f.id}`, body); return f.id; }
  return (await api('POST', '/workflows', body)).id;
}

async function main() {
  await waitHealthy();
  await ownerLogin();
  const state = existsSync(secretFile('state.json')) ? JSON.parse(readFileSync(secretFile('state.json'), 'utf8')) : {};
  const boot = await createKey('bootstrap-temporal', ['dataTable:create', 'dataTable:list', 'dataTable:read', 'dataTableColumn:read', 'dataTableColumn:create', 'dataTableRow:create', 'dataTableRow:read', 'dataTableRow:update',
    'workflow:create', 'workflow:read', 'workflow:list', 'workflow:update', 'workflow:activate'], 1);
  apiKey = boot.raw;
  try {
    const T = await ensureTables();
    log('tablas de datos:', Object.keys(T).join(', '));
    for (const n of ['webhook_poc.token', 'webhook_mc11.token', 'webhook_pruebas.token', 'webhook_revision.token']) if (!readSecret(n)) saveSecret(n, gen());
    const C = {
      poc: await ensureCredential('GROWTHIA webhook auth poc', 'httpHeaderAuth', { name: 'X-GrowthIA-Token', value: readSecret('webhook_poc.token') }),
      mc11: await ensureCredential('GROWTHIA webhook auth mc11', 'httpHeaderAuth', { name: 'X-GrowthIA-Token', value: readSecret('webhook_mc11.token') }),
      pruebas: await ensureCredential('GROWTHIA webhook pruebas orquestador', 'httpHeaderAuth', { name: 'X-GrowthIA-Token', value: readSecret('webhook_pruebas.token') }),
      revision: await ensureCredential('GROWTHIA webhook revisor', 'httpHeaderAuth', { name: 'X-GrowthIA-Token', value: readSecret('webhook_revision.token') }),
    };
    if (!state.integrityKeyId) { const k = await createKey('integridad-solo-lectura', ['workflow:read'], 365); state.integrityKeyId = k.id; C.n8n = await ensureCredential('GROWTHIA n8n API solo lectura (integridad)', 'n8nApi', { apiKey: k.raw, baseUrl: INTERNAL_URL + '/api/v1' }); }
    else C.n8n = await ensureCredential('GROWTHIA n8n API solo lectura (integridad)', 'n8nApi', {});
    let google = null;
    if (GOOGLE_KEY) {
      const sa = JSON.parse(readFileSync(GOOGLE_KEY, 'utf8'));
      google = await ensureCredential('GROWTHIA Google cuenta de servicio', 'googleApi', { email: sa.client_email, privateKey: sa.private_key, inpersonate: false, httpNode: false, region: 'global' });
      log('credencial Google creada para', sa.client_email.replace(/^[^@]{0,4}/, '****'));
    } else log('AVISO: no hay clave de cuenta de servicio de Google; el orquestador quedará inactivo');
    const map = { __DT_LOG__: T.growthia_poc_log, __DT_MC11AUTH__: T.mc11_autorizaciones, __DT_SOL__: T.orq_solicitudes, __DT_AUT__: T.orq_autorizaciones,
      __DT_INT__: T.orq_integridad, __DT_LOG2__: T.orq_log, __CRED_POC_ID__: C.poc, __CRED_MC11_ID__: C.mc11, __CRED_HARNESS_ID__: C.pruebas, __CRED_REVISION_ID__: C.revision,
      __DT_IDE__: T.orq_identidades, __DT_REF__: T.orq_referencias, __DT_CTL__: T.orq_control, __DT_BLO__: T.orq_bloqueos, __DT_LED__: T.orq_ledger,
      __CRED_N8N_ID__: C.n8n, __CRED_GOOGLE_ID__: google || 'SIN_CREDENCIAL_GOOGLE' };
    const existing = (await api('GET', '/workflows?limit=250')).data;
    const W = {};
    const order = ['fase1/GROWTHIA-POC-001', 'fase1/GROWTHIA-MC11-POC-001', 'fase2/GROWTHIA-OP-RESUMEN-VENTAS', 'fase2/GROWTHIA-OP-CONCILIACION', 'fase2/GROWTHIA-MC11-GATE-002', 'fase2/GROWTHIA-ORCHESTRATOR-001', 'fase2/GROWTHIA-ORQ-PRUEBAS-LOCAL', 'fase2/GROWTHIA-REVISION-001'];
    // Primera pasada: crear con marcadores de IDs pendientes; segunda pasada: completar referencias cruzadas
    for (let pass = 0; pass < 2; pass++) {
      for (const o of order) {
        const name = o.split('/')[1];
        const extra = { __W_OP__: W['GROWTHIA-OP-RESUMEN-VENTAS'] || '__W_OP__', __W_CONC__: W['GROWTHIA-OP-CONCILIACION'] || '__W_CONC__', __W_GATE__: W['GROWTHIA-MC11-GATE-002'] || '__W_GATE__',
          __W_CALLERS__: [W['GROWTHIA-ORCHESTRATOR-001'], W['GROWTHIA-ORQ-PRUEBAS-LOCAL'], W['GROWTHIA-REVISION-001']].filter(Boolean).join(',') || '__W_CALLERS__' };
        const { obj, pending } = template(join(WF, o + '.json'), { ...map, ...extra });
        if (pass === 1 && pending.length) throw new Error(`${name}: marcadores sin resolver ${pending}`);
        W[name] = await upsertWorkflow(obj, pass === 0 ? existing : (await api('GET', '/workflows?limit=250')).data);
        // Un gate ya publicado no admite referencias a operaciones sin publicar: la operación se publica primero
        if (name.startsWith('GROWTHIA-OP-')) await api('POST', `/workflows/${W[name]}/activate`);
      }
    }
    log('workflows:', Object.keys(W).join(', '));
    const toActivate = ['GROWTHIA-OP-RESUMEN-VENTAS', 'GROWTHIA-OP-CONCILIACION', 'GROWTHIA-MC11-GATE-002', 'GROWTHIA-POC-001', 'GROWTHIA-MC11-POC-001', 'GROWTHIA-ORQ-PRUEBAS-LOCAL', 'GROWTHIA-REVISION-001', ...(google ? ['GROWTHIA-ORCHESTRATOR-001'] : [])];
    for (const n of toActivate) { try { await api('POST', `/workflows/${W[n]}/activate`); } catch (e) { log('no se pudo activar', n, e.message.slice(0, 400)); } }
    // Registro de integridad: versiones aprobadas del gate y la operación
    const intRows = (await api('GET', `/data-tables/${T.orq_integridad}/rows?limit=50`)).data;
    for (const n of ['GROWTHIA-OP-RESUMEN-VENTAS', 'GROWTHIA-OP-CONCILIACION', 'GROWTHIA-MC11-GATE-002']) {
      const w = await api('GET', `/workflows/${W[n]}`);
      const row = intRows.find((r) => r.workflow_id === w.id);
      if (row) await api('PATCH', `/data-tables/${T.orq_integridad}/rows/update`, { filter: { type: 'and', filters: [{ columnName: 'workflow_id', condition: 'eq', value: w.id }] }, data: { version_id: w.versionId, nombre: n } });
      else await api('POST', `/data-tables/${T.orq_integridad}/rows`, { returnType: 'count', data: [{ workflow_id: w.id, nombre: n, version_id: w.versionId }] });
    }
    // MCP: no exponer workflows operativos (los controles no dependen del canal, pero se reduce la superficie)
    try { await rest('PATCH', '/rest/mcp/workflows/toggle-access', { availableInMCP: false, workflowIds: Object.values(W) }); } catch (e) { log('MCP:', e.message.slice(0, 120)); }
    // Autorización de la prueba de Marco (emitida por instrucción expresa de Miguel, Fase 2): solo datos ficticios, gasto 0, 3 usos, 7 días
    if (args['autorizar-prueba-marco'] !== undefined) {
      const auts = (await api('GET', `/data-tables/${T.orq_autorizaciones}/rows?limit=200`)).data;
      if (!auts.find((r) => r.auth_id === 'AUT-MARCO-PRUEBA-01'))
        await api('POST', `/data-tables/${T.orq_autorizaciones}/rows`, { returnType: 'count', data: [{ auth_id: 'AUT-MARCO-PRUEBA-01', proyecto: 'DEMO-MARCO', workflows: 'resumen_ventas',
          canales: 'drive', alcance: 'datos_ficticios', monto_max: 0, moneda: 'CLP', usos_max: 3, usos: 0, expira: new Date(Date.now() + 7 * 864e5).toISOString(), estado: 'ACTIVA', aprobado_por: 'Miguel' }] });
      log('autorización AUT-MARCO-PRUEBA-01 disponible (3 usos, 7 días, gasto 0)');
    }
    // Clave operativa para Claude Code: solo lectura de workflows y ejecuciones
    if (!readSecret('api_operativa.key')) { const k = await createKey('claude-code-operacion-solo-lectura', ['workflow:read', 'workflow:list', 'execution:read', 'execution:list'], 30); saveSecret('api_operativa.key', k.raw); }
    Object.assign(state, { workflows: W, tables: T, credentials: { ...C, google }, url: URL_, bootstrappedAt: new Date().toISOString() });
    writeFileSync(secretFile('state.json'), JSON.stringify(state, null, 2), { mode: 0o600 });
    log('listo. Estado en', secretFile('state.json'));
  } finally {
    try { await rest('DELETE', `/rest/api-keys/${boot.id}`); log('clave temporal de arranque eliminada'); } catch (e) { log('no se pudo eliminar la clave temporal', e.message); }
  }
}
main().catch((e) => { console.error('[bootstrap] ERROR', e.stack); process.exit(1); });
