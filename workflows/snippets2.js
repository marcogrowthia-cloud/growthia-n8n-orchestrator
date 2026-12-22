//@@ gate_validar +conciliacion +nucleo
// GROWTHIA-MC11-GATE-002 · Validación de formato, origen, vigencia y parámetros (sin IA)
const it = $input.first().json || {};
const meta = (it.meta && typeof it.meta === 'object') ? it.meta : {};
const s = it.solicitud;
const e = [];
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const str = (v, min, max = 2000) => typeof v === 'string' && v.trim().length >= min && v.length <= max;
const PROTOCOLO = Q09.PROTOCOLO;
const CANALES = ['drive', 'prueba_local'];
const ORIGENES_DRIVE = ['marco.growthia@gmail.com'];
const MIMES = ['application/vnd.google-apps.document', 'application/json', 'text/plain'];
const CAMPOS = ['protocolo', 'id_solicitud', 'proyecto', 'fecha_creacion', 'objetivo', 'workflow', 'parametros', 'alcance', 'criterios_aceptacion', 'autorizacion', 'costos', 'expira', 'estado', 'control'];
// Registro de workflows permitidos y su esquema de parámetros (no se aceptan nombres ni código arbitrario)
const WORKFLOWS = {
  resumen_ventas: (p, proyecto, err) => {
    const ok = ['moneda', 'iva_pct', 'items', 'demora_prueba_ms', 'fallo_prueba'];
    for (const k of Object.keys(p)) if (!ok.includes(k)) err.push(`parametros.${k} no permitido`);
    if (!['CLP', 'USD'].includes(p.moneda)) err.push("parametros.moneda debe ser 'CLP' o 'USD'");
    if (p.iva_pct !== undefined && (typeof p.iva_pct !== 'number' || p.iva_pct < 0 || p.iva_pct > 100)) err.push('parametros.iva_pct debe ser 0-100');
    if (p.demora_prueba_ms !== undefined && (!String(proyecto).startsWith('DEMO-') || !Number.isInteger(p.demora_prueba_ms) || p.demora_prueba_ms < 0 || p.demora_prueba_ms > 60000))
      err.push('parametros.demora_prueba_ms solo para proyectos DEMO- (0-60000)');
    if (p.fallo_prueba !== undefined && (!String(proyecto).startsWith('DEMO-') || !/^[A-Za-z0-9 ]{3,40}$/.test(String(p.fallo_prueba)))) err.push('parametros.fallo_prueba solo para proyectos DEMO-');
    if (!Array.isArray(p.items) || p.items.length < 1 || p.items.length > 100) { err.push('parametros.items debe tener 1 a 100 elementos'); return; }
    const seen = new Set();
    p.items.forEach((x, i) => {
      if (!isObj(x) || Object.keys(x).some((k) => !['sku', 'cantidad', 'precio_unitario'].includes(k))) { err.push(`items[${i}] con campos no permitidos`); return; }
      if (typeof x.sku !== 'string' || !/^[A-Z0-9-]{1,20}$/.test(x.sku)) err.push(`items[${i}].sku inválido`);
      else if (seen.has(x.sku)) err.push(`items[${i}].sku duplicado`); else seen.add(x.sku);
      if (!Number.isInteger(x.cantidad) || x.cantidad < 1 || x.cantidad > 1e6) err.push(`items[${i}].cantidad inválida`);
      if (typeof x.precio_unitario !== 'number' || !Number.isFinite(x.precio_unitario) || x.precio_unitario < 0 || x.precio_unitario > 1e9) err.push(`items[${i}].precio_unitario inválido`);
    });
  },
};
WORKFLOWS.conciliacion_cobros = (p, proyecto, err) => Conciliacion.validarConciliacion(p, err);
// Alcance por operación: solo la conciliación admite datos reales, sin datos personales y únicamente por el canal real (Drive)
const ALCANCES = { resumen_ventas: ['datos_ficticios'], conciliacion_cobros: ['datos_ficticios', 'datos_seudonimizados'] };
// Canal y origen
if (!CANALES.includes(meta.canal)) e.push(`Canal no permitido: ${meta.canal}`);
if (meta.canal === 'drive') {
  if (!ORIGENES_DRIVE.includes(meta.creado_por) || !ORIGENES_DRIVE.includes(meta.modificado_por)) e.push(`Origen no autorizado (creado_por=${meta.creado_por}, modificado_por=${meta.modificado_por})`);
  if (!MIMES.includes(meta.mime)) e.push(`Tipo de archivo no permitido: ${meta.mime}`);
}
if (it.error_parseo) e.push(`Formato ilegible: ${String(it.error_parseo).slice(0, 200)}`);
let id = null, hash = null, auth_id = null, workflow = null;
if (!isObj(s)) { if (!it.error_parseo) e.push('Solicitud ausente o no es un objeto JSON'); }
else {
  hash = Q09.hashDe(s);
  for (const k of Object.keys(s)) if (!CAMPOS.includes(k)) e.push(`Campo no permitido: ${k}`);
  for (const k of CAMPOS) if (s[k] === undefined) e.push(k === 'control' ? 'PRE_EXEC: Gate omitido (falta el bloque control)' : `Falta campo obligatorio: ${k}`);
  if (s.protocolo !== undefined && s.protocolo !== PROTOCOLO) e.push(`protocolo debe ser ${PROTOCOLO}`);
  if (typeof s.id_solicitud === 'string' && /^GRW-[0-9]{8}-[A-Z0-9]{4,12}$/.test(s.id_solicitud)) id = s.id_solicitud;
  else e.push('id_solicitud inválido (formato GRW-AAAAMMDD-XXXX)');
  if (s.proyecto !== undefined && !(typeof s.proyecto === 'string' && /^[A-Z0-9-]{3,32}$/.test(s.proyecto))) e.push('proyecto inválido (A-Z, 0-9, -)');
  if (s.objetivo !== undefined && !str(s.objetivo, 15, 500)) e.push('objetivo debe tener 15-500 caracteres');
  if (s.alcance !== undefined && !(Object.hasOwn(ALCANCES, s.workflow) ? ALCANCES[s.workflow] : ['datos_ficticios']).includes(s.alcance)) e.push('alcance no permitido para este workflow');
  else if (s.alcance === 'datos_seudonimizados' && (meta.canal !== 'drive' || String(s.proyecto).startsWith('DEMO-'))) e.push('datos_seudonimizados solo por Drive y fuera de proyectos DEMO-');
  if (s.criterios_aceptacion !== undefined && !(Array.isArray(s.criterios_aceptacion) && s.criterios_aceptacion.length >= 1 && s.criterios_aceptacion.length <= 20 && s.criterios_aceptacion.every((c) => str(c, 5, 300)))) e.push('criterios_aceptacion: 1-20 textos de 5-300 caracteres');
  if (s.autorizacion !== undefined) {
    if (isObj(s.autorizacion) && Object.keys(s.autorizacion).length === 1 && typeof s.autorizacion.auth_id === 'string' && /^[A-Z0-9-]{6,40}$/.test(s.autorizacion.auth_id)) auth_id = s.autorizacion.auth_id;
    else e.push('autorizacion debe contener solo auth_id (la aprobación no se autodeclara)');
  }
  if (s.costos !== undefined && !(isObj(s.costos) && Object.keys(s.costos).every((k) => ['monto_estimado', 'moneda'].includes(k)) && typeof s.costos.monto_estimado === 'number' && s.costos.monto_estimado >= 0 && ['CLP', 'USD'].includes(s.costos.moneda))) e.push('costos inválidos (monto_estimado >= 0, moneda CLP/USD)');
  if (s.estado !== undefined && s.estado !== 'PENDIENTE') e.push("estado debe ser 'PENDIENTE'");
  const now = Date.now(), fc = Date.parse(s.fecha_creacion), ex = Date.parse(s.expira);
  if (s.fecha_creacion !== undefined) { if (Number.isNaN(fc)) e.push('fecha_creacion no es ISO'); else if (fc > now + 5 * 60e3) e.push('fecha_creacion en el futuro'); else if (now - fc > 7 * 864e5) e.push('fecha_creacion con más de 7 días'); }
  if (s.expira !== undefined) { if (Number.isNaN(ex)) e.push('expira no es ISO'); else if (ex <= now) e.push('Solicitud EXPIRADA'); else if (!Number.isNaN(fc) && ex - fc > 7 * 864e5) e.push('expira supera 7 días desde la creación'); }
  if (typeof s.workflow === 'string' && Object.hasOwn(WORKFLOWS, s.workflow)) {
    workflow = s.workflow;
    if (!isObj(s.parametros)) e.push('parametros debe ser un objeto'); else WORKFLOWS[s.workflow](s.parametros, s.proyecto, e);
  } else if (s.workflow !== undefined) e.push(`Workflow no permitido: ${String(s.workflow).slice(0, 60)}`);
}
return [{ json: { id_solicitud: id, auth_id, workflow, hash, errores: e, solicitud: isObj(s) ? s : null, meta } }];
//@@ gate_decidir +nucleo
// GROWTHIA-MC11-GATE-002 · Decisión: duplicados, manipulación, recuperación y autorización registrada por un humano
const crypto = require('crypto');
const v = $('Validar solicitud').first().json;
const prev = $('Buscar solicitud previa').first().json || {};
const a = $('Buscar autorización').first().json || {};
const filas = (n) => $(n).all().map((i) => i.json).filter((x) => x.id);
const APROBADORES = ['Miguel'];
const RECUPERACION_MS = 120000, MAX_INTENTOS = 3;
const now = new Date();
const motivos = [...v.errores];
let decision = 'RECHAZAR', registrar_rechazo = false, intentos = 1;
const verif = { formato: v.errores.length === 0, duplicado: true, autorizacion: false, gasto: false };
let pre = { go: false, motivos: [], controles: null };
let recuperar = false;
if (!v.id_solicitud) decision = 'RECHAZAR';
else if (prev.id) {
  if (prev.hash !== v.hash) { motivos.push('MANIPULADA: el id_solicitud ya fue recibido con otro contenido'); verif.duplicado = false; }
  else if (prev.estado === 'EN_PROCESO') {
    const stale = now - new Date(prev.actualizada) > RECUPERACION_MS;
    if (stale && (prev.intentos || 0) < MAX_INTENTOS) { recuperar = true; intentos = (prev.intentos || 0) + 1; }
    else if (stale) motivos.push(`Recuperación agotada (${prev.intentos} intentos)`);
    else { decision = 'EN_CURSO'; motivos.push('Solicitud en curso en otra ejecución'); }
  } else { motivos.push(`DUPLICADA: ya registrada con estado ${prev.estado}`); verif.duplicado = false; }
} else if (motivos.length) registrar_rechazo = true;
if (v.id_solicitud && (recuperar || !prev.id) && !motivos.length) {
  // Solicitud nueva o recuperación tras interrupción: en ambos casos se verifica TODO de nuevo contra los registros humanos
  const s = v.solicitud, m = [];
  if (!a.id) m.push(`Autorización ${v.auth_id} no existe en el registro`);
  else {
    if (a.estado !== 'ACTIVA') m.push(`Autorización en estado ${a.estado}`);
    if (!APROBADORES.includes(a.aprobado_por)) m.push('Aprobador no habilitado');
    if (!a.expira || new Date(a.expira) <= now) m.push('Autorización vencida');
    if (a.proyecto !== s.proyecto) m.push(`Autorización emitida para otro proyecto (${a.proyecto})`);
    if (!String(a.workflows || '').split(',').map((x) => x.trim()).includes(v.workflow)) m.push(`Workflow ${v.workflow} no autorizado para esta autorización`);
    if (!String(a.canales || '').split(',').map((x) => x.trim()).includes(v.meta.canal)) m.push(`Canal ${v.meta.canal} no autorizado`);
    if (a.alcance !== s.alcance) m.push('Alcance distinto al autorizado');
    // En una recuperación el uso ya se consumió: no se exige otro
    if (!recuperar && (a.usos || 0) >= (a.usos_max || 0)) m.push(`Autorización agotada (${a.usos}/${a.usos_max} usos)`);
    if (!m.length) verif.autorizacion = true;
    const max = typeof a.monto_max === 'number' ? a.monto_max : 0;
    if (s.costos.monto_estimado > max || (s.costos.monto_estimado > 0 && s.costos.moneda !== a.moneda)) m.push(`Gasto no autorizado: ${s.costos.monto_estimado} ${s.costos.moneda} (máximo ${max} ${a.moneda || ''})`);
    else verif.gasto = true;
  }
  pre = Q09.preExec({ solicitud: s, identidades: filas('Leer identidades'), referencias: filas('Leer referencias'), bloqueos: filas('Leer bloqueos'), ahora: now });
  if (!pre.go) m.push(...pre.motivos);
  if (m.length) { motivos.push(...m); registrar_rechazo = !recuperar; } else decision = recuperar ? 'RECUPERAR' : 'EJECUTAR';
}
verif.pre_exec = pre.controles;
const ejecutar = decision === 'EJECUTAR' || decision === 'RECUPERAR';
const c = v.solicitud && v.solicitud.control;
return [{ json: {
  decision, motivos, verificaciones: verif, registrar_rechazo,
  // 0 ejecutar · 1 rechazo nuevo · 2 solo responder · 3 recuperación denegada (cierra la solicitud como RECHAZADA)
  salida: ejecutar ? 0 : registrar_rechazo ? 1 : recuperar ? 3 : 2,
  ticket: ejecutar ? crypto.randomUUID() : null, intentos,
  usos_nuevo: decision === 'EJECUTAR' ? (a.usos || 0) + 1 : null,
  ahora: now.toISOString(),
  encargo: ejecutar ? { encargo_hash: pre.encargo_hash, solicitud_json: JSON.stringify(v.solicitud), huella_revisor: pre.huella_revisor,
    orquestador: c.orquestador.identidad, ejecutor: c.ejecutor.identidad, contraparte: c.contraparte.identidad, revisor: c.revisor.identidad,
    clase: Q09.claseCaso(a, v.solicitud, v.meta.canal) } : null,
} }];
//@@ gate_preparar
// Construye la llamada al workflow permitido (lista cerrada; nunca un nombre o código recibido)
const v = $('Validar solicitud').first().json;
const d = $('Decisión MC11').first().json;
const MAPA = { resumen_ventas: 'GROWTHIA-OP-RESUMEN-VENTAS', conciliacion_cobros: 'GROWTHIA-OP-CONCILIACION' };
if (!Object.hasOwn(MAPA, v.workflow)) throw new Error('Workflow fuera del mapa permitido');
return [{ json: { id_solicitud: v.id_solicitud, ticket: d.ticket, workflow: v.workflow, proyecto: v.solicitud.proyecto, parametros: v.solicitud.parametros } }];
//@@ gate_eslabon_pre +nucleo
// Anota PRE_EXEC en la bitácora encadenada ANTES de ejecutar: si no se puede anotar, no se ejecuta
const v = $('Validar solicitud').first().json, d = $('Decisión MC11').first().json;
return [{ json: Q09.eslabon($input.first().json, { request_id: v.id_solicitud, transicion: 'PRE_EXEC_GO', actor: d.encargo.contraparte, sesion: v.solicitud.control.contraparte.sesion,
  datos: { encargo_hash: d.encargo.encargo_hash, orquestador: d.encargo.orquestador, ejecutor: d.encargo.ejecutor, revisor: d.encargo.revisor, decision: d.decision }, execution_id: $execution.id, fecha: new Date().toISOString() }) }];
//@@ gate_retener +nucleo
// La operación terminó: se calcula el hash del resultado y se RETIENE hasta el dictamen del revisor
const r = $input.first().json.resultado;
if (!r) throw new Error('La operación no devolvió resultado');
const resultado = Q09.canon(r);
return [{ json: { resultado, resultado_hash: Q09.sha256(resultado) } }];
//@@ gate_fallo +nucleo
// Clasifica el fallo: el segundo equivalente deja el método BLOQUEADO
const v = $('Validar solicitud').first().json;
const filas = $('Leer bloqueos').all().map((i) => i.json).filter((x) => x.id);
const e = $input.first().json.error;
const mensaje = String((e && e.message) || e || 'error en la operación');
return [{ json: { ...Q09.registrarFallo(mensaje, filas), clave: [v.solicitud.proyecto, v.workflow, Q09.huellaError(mensaje)].join('|'), proyecto: v.solicitud.proyecto, workflow: v.workflow, ultima_solicitud: v.id_solicitud, mensaje } }];
//@@ gate_respuesta
// Respuesta del gate para solicitudes de ejecución. Nunca incluye el resultado: solo PRE_DELIVERY lo libera.
const v = $('Validar solicitud').first().json;
const d = $('Decisión MC11').first().json;
let estado, resultado_hash = null, errores = [...d.motivos];
if ($('Retener resultado').isExecuted) { estado = 'EN_REVISION'; resultado_hash = $('Retener resultado').first().json.resultado_hash; }
else if ($('Clasificar fallo').isExecuted) {
  const f = $('Clasificar fallo').first().json; estado = 'ERROR'; errores.push(f.mensaje);
  errores.push(f.estado === 'BLOQUEADO' ? `C07: segundo fallo equivalente, método BLOQUEADO (${f.cuenta})` : 'C07: primer fallo, el reintento exige correccion declarada');
}
else if (d.decision === 'EN_CURSO') estado = 'EN_CURSO';
else estado = 'RECHAZADA';
return [{ json: {
  id_solicitud: v.id_solicitud, estado, decision: d.decision, workflow: v.workflow,
  proyecto: v.solicitud ? v.solicitud.proyecto : null, resultado: null, errores,
  evidencias: { hash_solicitud: v.hash, encargo_hash: d.encargo ? d.encargo.encargo_hash : null, resultado_hash, clase: d.encargo ? d.encargo.clase : null, verificaciones: d.verificaciones, intento: d.intentos, gate_execution_id: $execution.id, canal: v.meta.canal, archivo_id: v.meta.archivo_id || null },
  fecha_ejecucion: new Date().toISOString(),
  costos: { ia: 0, nota: 'Sin llamadas a modelos de IA; costo de infraestructura no medible por ejecución' },
} }];
//@@ gate_eslabon_fin +nucleo
// Encadena el desenlace de cada intento, incluidos los NO-GO
const r = $('Construir respuesta').first().json;
return [{ json: Q09.eslabon($input.first().json, { request_id: r.id_solicitud, transicion: { EN_REVISION: 'EJECUTADA_RETENIDA', ERROR: 'EJECUCION_ERROR', EN_CURSO: 'EN_CURSO' }[r.estado] || 'PRE_EXEC_NO_GO', actor: 'gate',
  datos: { estado: r.estado, resultado_hash: r.evidencias.resultado_hash, errores: r.errores }, execution_id: $execution.id, fecha: new Date().toISOString() }) }];
//@@ rev_validar +nucleo
// Mensajes de revisión: LECTURA_REVISION (solo canal del revisor) y DICTAMEN
const it = $input.first().json || {}, m = it.solicitud, canal = it.meta && it.meta.canal, e = [];
if (m.protocolo !== Q09.PROTOCOLO) e.push(`protocolo debe ser ${Q09.PROTOCOLO}`);
const id = typeof m.id_solicitud === 'string' && /^GRW-[0-9]{8}-[A-Z0-9]{4,12}$/.test(m.id_solicitud) ? m.id_solicitud : null;
if (!id) e.push('id_solicitud inválido');
const canales = m.tipo === 'LECTURA_REVISION' ? ['revision'] : ['revision', 'drive'];
if (!canales.includes(canal)) e.push(`Canal no permitido para ${m.tipo}: ${canal}`);
if (canal === 'drive') {
  const o = ['marco.growthia@gmail.com'];
  if (!o.includes(it.meta.creado_por) || !o.includes(it.meta.modificado_por)) e.push('Origen no autorizado');
}
return [{ json: { id_solicitud: id, errores: e, mensaje: m, meta: it.meta || {} } }];
//@@ rev_decidir +nucleo
// Lectura del revisor y PRE_DELIVERY: la entrega se decide aquí, nunca en la respuesta de la ejecución
const crypto = require('crypto');
const v = $('Validar revisión').first().json, m = v.mensaje, ahora = new Date();
const filas = (n) => $(n).all().map((i) => i.json).filter((x) => x.id);
const fila = filas('Leer solicitud en revisión')[0] || null, enc = filas('Leer encargo')[0] || null;
let encargo = null;
if (enc) { try { encargo = { ...enc, solicitud: JSON.parse(enc.solicitud_json) }; } catch { encargo = null; } }
const ctx = { mensaje: m, encargo, fila, identidades: filas('Leer identidades (revisión)'), referencias: filas('Leer referencias (revisión)'), ahora };
const lectura = m.tipo === 'LECTURA_REVISION';
const r = v.errores.length ? { go: false, motivos: v.errores } : lectura ? Q09.lecturaRevision(ctx) : Q09.preDelivery(ctx);
// 0 lectura · 1 entrega aceptada · 2 rechazo del revisor · 3 NO-GO
const salida = !r.go ? 3 : lectura ? 0 : m.decision === 'ACEPTAR' ? 1 : 2;
const transicion = ['LECTURA_REVISION', 'PRE_DELIVERY_GO', 'PRE_DELIVERY_RECHAZO', 'PRE_DELIVERY_NO_GO'][salida];
const s = encargo && encargo.solicitud;
// Todo rechazo del revisor cuenta como el mismo fallo para el proyecto y workflow, aunque cambie la redacción del motivo
const fallo = salida === 2 ? Q09.registrarFallo('revision rechazada', filas('Leer bloqueos (revisión)').filter((x) => x.proyecto === s.proyecto && x.workflow === s.workflow)) : null;
return [{ json: { salida, transicion, motivos: r.motivos, id_solicitud: v.id_solicitud, acuse: salida === 0 ? crypto.randomUUID() : null, proyecto: s ? s.proyecto : null, workflow: s ? s.workflow : null,
  fallo: fallo && { ...fallo, ultimo_error: `Revisión rechazada: ${m.motivo}`.slice(0, 500), clave: [s.proyecto, s.workflow, fallo.huella_error].join('|') } } }];
//@@ rev_eslabon +nucleo
// Todo intento de lectura o entrega queda encadenado antes de producir efecto
const v = $('Validar revisión').first().json, d = $('Decisión PRE_DELIVERY').first().json, m = v.mensaje, r = m.revisor || {};
return [{ json: Q09.eslabon($input.first().json, { request_id: v.id_solicitud, transicion: d.transicion, actor: String(r.identidad || 'desconocido').slice(0, 60), sesion: String(r.sesion || '').slice(0, 200),
  datos: { mensaje_hash: Q09.hashDe(m), motivos: d.motivos }, execution_id: $execution.id, fecha: new Date().toISOString() }) }];
//@@ rev_respuesta
// Respuesta a lectura o dictamen. El resultado solo sale en la lectura del revisor designado o tras PRE_DELIVERY GO.
const v = $('Validar revisión').first().json, d = $('Decisión PRE_DELIVERY').first().json;
const filas = (n) => $(n).all().map((i) => i.json).filter((x) => x.id);
const enc = filas('Leer encargo')[0], fila = filas('Leer solicitud en revisión')[0];
const estado = ['LECTURA_OK', 'ENTREGADA', 'RECHAZADA_REVISION', 'RECHAZADA'][d.salida];
const s = enc && d.salida === 0 ? JSON.parse(enc.solicitud_json) : null;
return [{ json: {
  id_solicitud: v.id_solicitud, estado, decision: d.transicion, workflow: d.workflow, proyecto: d.proyecto,
  resultado: d.salida <= 1 ? JSON.parse(fila.resultado) : null, errores: d.salida === 2 ? [`Rechazada por el revisor: ${v.mensaje.motivo}`] : d.motivos,
  revision: s ? { acuse: d.acuse, encargo_hash: enc.encargo_hash, resultado_hash: enc.resultado_hash, criterios_aceptacion: s.criterios_aceptacion, referencias: s.control.referencias, objetivo: s.objetivo, parametros: s.parametros } : null,
  evidencias: { encargo_hash: enc ? enc.encargo_hash : null, resultado_hash: enc ? enc.resultado_hash : null, clase: enc ? enc.clase : null, revisor: (v.mensaje.revisor || {}).identidad || null, gate_execution_id: $execution.id, canal: v.meta.canal, archivo_id: v.meta.archivo_id || null },
  fecha_ejecucion: new Date().toISOString(), costos: { ia: 0 },
} }];
//@@ op_resumen
// GROWTHIA-OP-RESUMEN-VENTAS · Solo ejecuta con un ticket vigente emitido por el gate MC11
const inp = $('Entrada').first().json;
const row = $input.first().json || {};
if (!row.id || row.estado !== 'EN_PROCESO' || !inp.ticket || row.ticket !== inp.ticket)
  throw new Error('Ticket MC11 inválido o ausente: ejecución directa no autorizada');
const p = inp.parametros;
if (p.fallo_prueba) throw new Error(`Fallo de prueba: ${p.fallo_prueba}`); // solo DEMO- (lo valida el gate)
if (p.demora_prueba_ms) { const t = Date.now() + p.demora_prueba_ms; while (Date.now() < t) { /* espera de prueba (solo DEMO-) */ } }
const dec = p.moneda === 'CLP' ? 0 : 2, iva_pct = p.iva_pct ?? 19;
const r = (x) => Math.round(x * 10 ** dec) / 10 ** dec;
const lineas = p.items.map((x) => ({ sku: x.sku, cantidad: x.cantidad, precio_unitario: x.precio_unitario, importe: r(x.cantidad * x.precio_unitario) }))
  .sort((a, b) => b.importe - a.importe || a.sku.localeCompare(b.sku));
const neto = r(lineas.reduce((s, l) => s + l.importe, 0)), iva = r(neto * iva_pct / 100);
const canon = JSON.stringify({ m: p.moneda, i: iva_pct, l: lineas });
let h = 0x811c9dc5; for (let i = 0; i < canon.length; i++) { h ^= canon.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
return [{ json: { resultado: { moneda: p.moneda, lineas, unidades_totales: lineas.reduce((s, l) => s + l.cantidad, 0), neto, iva_pct, iva, total: r(neto + iva), sku_mayor_importe: lineas[0].sku, huella: h.toString(16).padStart(8, '0'), motor: 'n8n Code node (sin IA)' } } }];
//@@ op_conciliacion +conciliacion
// GROWTHIA-OP-CONCILIACION · Solo ejecuta con un ticket vigente emitido por el gate MC11. Solo lee e informa.
const inp = $('Entrada').first().json;
const row = $input.first().json || {};
if (!row.id || row.estado !== 'EN_PROCESO' || !inp.ticket || row.ticket !== inp.ticket)
  throw new Error('Ticket MC11 inválido o ausente: ejecución directa no autorizada');
return [{ json: { resultado: Conciliacion.conciliar(inp.parametros) } }];
//@@ orq_integridad
// Verifica que el gate y la operación sean exactamente las versiones aprobadas
const aprobadas = $('Leer versiones aprobadas').all().map((i) => i.json).filter((r) => r.workflow_id);
const actuales = [$('Leer gate').first().json, $('Leer operación').first().json, $('Leer conciliación').first().json];
const fallas = [];
for (const w of actuales) {
  const ap = aprobadas.find((r) => r.workflow_id === w.id);
  if (!ap) fallas.push(`${w.name}: sin versión aprobada registrada`);
  else if (ap.version_id !== w.versionId || (w.activeVersionId && ap.version_id !== w.activeVersionId)) fallas.push(`${w.name}: versión ${w.versionId} distinta de la aprobada ${ap.version_id}`);
}
return [{ json: { integridad_ok: fallas.length === 0, fallas, fecha: new Date().toISOString(), execution_id: $execution.id } }];
//@@ orq_meta
// Normaliza metadatos de Drive (origen, tipo, carpeta) de cada archivo detectado
const F02 = '1kbNruKGtUoankAqFyVetmVc_-iuDtgHt';
return $input.all().filter((i) => i.json.id).map((i) => {
  const f = i.json;
  return { json: { meta: {
    canal: 'drive', archivo_id: f.id, archivo_nombre: f.name, mime: f.mimeType,
    creado_por: f.owners && f.owners[0] ? f.owners[0].emailAddress : null,
    modificado_por: f.lastModifyingUser ? f.lastModifyingUser.emailAddress : null,
    modificado_en: f.modifiedTime, carpeta: (f.parents || []).includes(F02) ? '02_EN_PROCESO' : '01_SOLICITUDES',
  } } };
});
//@@ orq_parsear
// Extrae el JSON de la solicitud desde texto (Docs exportado, .json o .txt). Nunca ejecuta su contenido.
const metas = $('Preparar metadatos').all();
return $input.all().map((it, idx) => {
  const meta = metas[idx].json.meta;
  let solicitud = null, error_parseo = null;
  try {
    let t = String(it.json.texto ?? '');
    if (it.json.error) throw new Error('No se pudo leer el archivo: ' + it.json.error);
    if (t.length > 20000) throw new Error('Archivo demasiado grande (>20000 caracteres)');
    t = t.replace(/^﻿/, '').replace(/[“”„]/g, '"').replace(/[‘’]/g, "'").replace(/ /g, ' ');
    const a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a < 0 || b <= a) throw new Error('No contiene un objeto JSON');
    solicitud = JSON.parse(t.slice(a, b + 1));
  } catch (err) { error_parseo = err.message; }
  return { json: { solicitud, error_parseo, meta } };
});
//@@ orq_preparar_registro
// Une la respuesta del gate con el archivo y decide el destino en Drive
const F03 = '1ilxgWMn0o95SbIOE5Aw0P2PJjbtXNhR3', F04 = '1ByUR3wUd5g5Q7tjyCj0bc1QQeU4kqqdb';
const cargas = $('Recuperar carga').all();
return $input.all().map((it, idx) => {
  const r = it.json, meta = cargas[idx].json.meta;
  const estado = r.estado || 'ERROR';
  return { json: {
    finalizar: estado !== 'EN_CURSO', destino: ['EN_REVISION', 'ENTREGADA'].includes(estado) ? F03 : F04, archivo_id: meta.archivo_id,
    fila: {
      id_solicitud: r.id_solicitud || `SIN-ID (${meta.archivo_nombre})`, fecha_ejecucion: r.fecha_ejecucion || new Date().toISOString(),
      estado_final: estado, workflow: r.workflow || '', proyecto: r.proyecto || '',
      resultado_json: r.resultado ? JSON.stringify(r.resultado) : '', evidencias: JSON.stringify({ ...(r.evidencias || {}), orquestador_execution_id: $execution.id, archivo: meta.archivo_nombre }),
      errores: (r.errores || [r.error || 'sin respuesta del gate']).join(' | '), costo_ia: '0 (sin IA)', costo_infra: 'no medible por ejecución',
      execution_id: String($execution.id), archivo_solicitud: `https://drive.google.com/file/d/${meta.archivo_id}`,
    },
  } };
});
