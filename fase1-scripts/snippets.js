//@@ poc_validar
// GROWTHIA-POC-001 · Validación determinista de la instrucción (sin IA)
const body = $input.first().json.body;
const errors = [];
const ALLOWED = ['request_id', 'cliente_ficticio', 'tarea', 'moneda', 'iva_pct', 'items', 'simular_error'];
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
if (!isObj(body)) {
  return [{ json: { valid: false, request_id: null, errors: ['El cuerpo debe ser un objeto JSON'] } }];
}
for (const k of Object.keys(body)) if (!ALLOWED.includes(k)) errors.push(`Campo no permitido: ${k}`);
const rid = body.request_id;
if (typeof rid !== 'string' || !/^[A-Za-z0-9_-]{6,64}$/.test(rid)) errors.push('request_id obligatorio (6-64 caracteres A-Z, 0-9, _ o -)');
if (body.cliente_ficticio !== undefined && (typeof body.cliente_ficticio !== 'string' || !/^[A-Z0-9-]{3,32}$/.test(body.cliente_ficticio)))
  errors.push('cliente_ficticio debe ser 3-32 caracteres A-Z, 0-9 o -');
if (body.tarea !== 'resumen_ventas') errors.push("tarea debe ser 'resumen_ventas'");
if (!['CLP', 'USD'].includes(body.moneda)) errors.push("moneda debe ser 'CLP' o 'USD'");
const iva = body.iva_pct === undefined ? 19 : body.iva_pct;
if (typeof iva !== 'number' || !Number.isFinite(iva) || iva < 0 || iva > 100) errors.push('iva_pct debe ser un número entre 0 y 100');
if (body.simular_error !== undefined && typeof body.simular_error !== 'boolean') errors.push('simular_error debe ser booleano');
if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 100) {
  errors.push('items debe ser una lista de 1 a 100 elementos');
} else {
  const seen = new Set();
  body.items.forEach((it, i) => {
    if (!isObj(it)) { errors.push(`items[${i}] debe ser un objeto`); return; }
    if (typeof it.sku !== 'string' || !/^[A-Z0-9-]{1,20}$/.test(it.sku)) errors.push(`items[${i}].sku inválido`);
    else if (seen.has(it.sku)) errors.push(`items[${i}].sku duplicado: ${it.sku}`); else seen.add(it.sku);
    if (!Number.isInteger(it.cantidad) || it.cantidad < 1 || it.cantidad > 1000000) errors.push(`items[${i}].cantidad debe ser entero >= 1`);
    if (typeof it.precio_unitario !== 'number' || !Number.isFinite(it.precio_unitario) || it.precio_unitario < 0) errors.push(`items[${i}].precio_unitario debe ser número >= 0`);
  });
}
const valid = errors.length === 0;
return [{ json: {
  valid, errors,
  request_id: typeof rid === 'string' ? rid.slice(0, 64) : null,
  input: valid ? { cliente: body.cliente_ficticio ?? 'SIN-CLIENTE', moneda: body.moneda, iva_pct: iva, items: body.items, simular_error: body.simular_error === true } : null,
} }];
//@@ poc_procesar
// GROWTHIA-POC-001 · Procesamiento determinista (misma entrada => mismo resultado)
const inp = $('Validar entrada').first().json.input;
if (inp.simular_error) throw new Error('Error simulado solicitado por la prueba (simular_error=true)');
const dec = inp.moneda === 'CLP' ? 0 : 2;
const r = (x) => Math.round(x * 10 ** dec) / 10 ** dec;
const lineas = inp.items
  .map((it) => ({ sku: it.sku, cantidad: it.cantidad, precio_unitario: it.precio_unitario, importe: r(it.cantidad * it.precio_unitario) }))
  .sort((a, b) => b.importe - a.importe || a.sku.localeCompare(b.sku));
const neto = r(lineas.reduce((s, l) => s + l.importe, 0));
const iva = r(neto * inp.iva_pct / 100);
const canon = JSON.stringify({ c: inp.cliente, m: inp.moneda, i: inp.iva_pct, l: lineas });
let h = 0x811c9dc5; // FNV-1a 32 bits: huella reproducible del cálculo
for (let i = 0; i < canon.length; i++) { h ^= canon.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
return [{ json: { resultado: {
  cliente: inp.cliente, moneda: inp.moneda, lineas,
  unidades_totales: lineas.reduce((s, l) => s + l.cantidad, 0),
  neto, iva_pct: inp.iva_pct, iva, total: r(neto + iva),
  sku_mayor_importe: lineas[0].sku,
  huella: h.toString(16).padStart(8, '0'),
  motor: 'n8n Code node (sin IA)',
} } }];
//@@ mc11_validar
// GROWTHIA-MC11-POC-001 · Validación estructural obligatoria (sin IA)
const body = $input.first().json.body;
const e = [];
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const str = (v, min) => typeof v === 'string' && v.trim().length >= min;
const ALLOWED = ['request_id', 'operacion', 'objetivo', 'herramienta', 'evidencia_disponibilidad', 'criterios_aceptacion', 'autorizacion', 'gasto'];
const OPERACIONES = ['generar_reporte_demo'];
const HERRAMIENTAS = ['n8n', 'python', 'nodejs', 'playwright', 'github'];
if (!isObj(body)) return [{ json: { request_id: null, auth_id: null, errores: ['El cuerpo debe ser un objeto JSON'], solicitud: null } }];
for (const k of Object.keys(body)) if (!ALLOWED.includes(k)) e.push(`Campo no permitido (posible intento de omitir controles): ${k}`);
if (!str(body.request_id, 6) || !/^[A-Za-z0-9_-]{6,64}$/.test(body.request_id)) e.push('request_id obligatorio');
if (!OPERACIONES.includes(body.operacion)) e.push(`operacion no registrada; permitidas: ${OPERACIONES.join(', ')}`);
// 1. Objetivo definido
if (!str(body.objetivo, 15)) e.push('Objetivo no definido (mínimo 15 caracteres)');
// 2. Herramienta seleccionada
const h = body.herramienta;
if (!isObj(h) || !HERRAMIENTAS.includes(h.nombre)) e.push(`Herramienta no seleccionada o no registrada; permitidas: ${HERRAMIENTAS.join(', ')}`);
else if (!str(h.justificacion, 10)) e.push('Herramienta sin justificación (mínimo 10 caracteres)');
// 3. Evidencia de disponibilidad (reciente, no futura)
const ev = body.evidencia_disponibilidad;
if (!isObj(ev) || !str(ev.fuente, 3) || ev.resultado !== 'disponible' || typeof ev.verificado_en !== 'string') {
  e.push("Evidencia de disponibilidad ausente (requiere fuente, verificado_en ISO y resultado='disponible')");
} else {
  const t = Date.parse(ev.verificado_en), now = Date.now();
  if (Number.isNaN(t)) e.push('verificado_en no es una fecha ISO válida');
  else if (t > now + 5 * 60e3) e.push('Evidencia con fecha futura');
  else if (now - t > 24 * 3600e3) e.push('Evidencia vencida (más de 24 h)');
}
// 4. Criterios de aceptación
const ca = body.criterios_aceptacion;
if (!Array.isArray(ca) || ca.length < 1 || ca.length > 20 || !ca.every((c) => str(c, 5))) e.push('Criterios de aceptación ausentes (1 a 20 textos de 5+ caracteres)');
// 5. Autorización (solo referencia; la validez se comprueba contra la tabla mc11_autorizaciones)
const a = body.autorizacion;
if (!isObj(a) || !str(a.auth_id, 6) || Object.keys(a).some((k) => k !== 'auth_id')) e.push('Autorización ausente: se requiere solo autorizacion.auth_id (la aprobación no puede autodeclararse)');
// 6. Gasto declarado explícitamente
const g = body.gasto;
if (!isObj(g) || typeof g.monto_estimado !== 'number' || !Number.isFinite(g.monto_estimado) || g.monto_estimado < 0 || !['CLP', 'USD'].includes(g.moneda))
  e.push('Gasto no declarado (gasto.monto_estimado >= 0 y gasto.moneda CLP/USD son obligatorios)');
return [{ json: {
  request_id: typeof body.request_id === 'string' ? body.request_id.slice(0, 64) : null,
  auth_id: isObj(a) && typeof a.auth_id === 'string' ? a.auth_id.slice(0, 64) : null,
  errores: e,
  solicitud: e.length ? null : body,
} }];
//@@ mc11_gate
// GROWTHIA-MC11-POC-001 · Decisión del gate: combina validación + autorización registrada por un humano
const v = $('Validar condiciones MC11').first().json;
const row = $input.first().json || {};
const motivos = [...v.errores];
const verificaciones = { objetivo: false, herramienta: false, evidencia: false, criterios: false, autorizacion: false, gasto: false };
const APROBADORES = ['Miguel', 'Marco'];
if (!motivos.length) {
  const s = v.solicitud;
  Object.assign(verificaciones, { objetivo: true, herramienta: true, evidencia: true, criterios: true });
  if (!row.id) motivos.push(`Autorización ${v.auth_id} no existe en el registro`);
  else {
    if (row.estado !== 'APROBADA') motivos.push(`Autorización en estado ${row.estado}, no APROBADA`);
    if (row.usada === true) motivos.push('Autorización ya utilizada (no reutilizable)');
    if (row.operacion !== s.operacion) motivos.push(`Autorización emitida para otra operación (${row.operacion})`);
    if (!APROBADORES.includes(row.aprobado_por)) motivos.push('Aprobador no autorizado');
    if (!row.expira || Date.parse(row.expira) < Date.now()) motivos.push('Autorización vencida');
    if (!motivos.length) verificaciones.autorizacion = true;
    const max = typeof row.monto_max === 'number' ? row.monto_max : 0;
    if (s.gasto.monto_estimado > max) motivos.push(`Gasto no autorizado: estimado ${s.gasto.monto_estimado} ${s.gasto.moneda} > máximo autorizado ${max}`);
    else verificaciones.gasto = true;
  }
}
return [{ json: { permitido: motivos.length === 0, motivos, verificaciones } }];
//@@ mc11_operacion
// GROWTHIA-MC11-POC-001 · Operación controlada (ficticia y determinista); solo se alcanza si el gate lo permite
const s = $('Validar condiciones MC11').first().json.solicitud;
const canon = JSON.stringify([s.request_id, s.operacion, s.objetivo, s.criterios_aceptacion]);
let h = 0x811c9dc5;
for (let i = 0; i < canon.length; i++) { h ^= canon.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
return [{ json: { resultado: {
  reporte_id: 'RPT-DEMO-' + h.toString(16).padStart(8, '0').toUpperCase(),
  operacion: s.operacion, herramienta: s.herramienta.nombre,
  criterios_registrados: s.criterios_aceptacion.length,
  nota: 'Operación ficticia de prueba; no toca sistemas externos ni genera gasto',
} } }];
