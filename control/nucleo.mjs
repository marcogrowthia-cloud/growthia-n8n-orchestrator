// GROWTHIA · Núcleo de control Q09: PRE_EXEC y PRE_DELIVERY (C01–C07).
// Funciones puras y deterministas, sin red ni IA. Las pruebas importan este archivo y
// workflows/gen2.py lo incrusta tal cual en los nodos Code del gate, así que hay una sola fuente.
import crypto from 'node:crypto';
import { evaluar } from './candidato-q09/gate_original.mjs';
//@@inicio
export const PROTOCOLO = 'GROWTHIA-ORQ/2';
export const HUMANOS_AUTORIZADOS = ['Miguel']; // únicos que registran identidades y referencias o liberan bloqueos
const PRESUPUESTO_ADICIONAL = 0; // mandato Q09: ningún gasto adicional, aunque exista una autorización con tope mayor
const HORA = 3600e3, VIGENCIA_MAX = 24 * HORA, LECTURA_MAX = 15 * 60e3, DESFASE = 5 * 60e3;
const esObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const RELLENO = /^(pendiente|no verificado|desconocido|sin evidencia|n\/a|tbd|null|undefined|fixture|dummy|test)$/i;
const texto = (v, min = 1, max = 2000) => typeof v === 'string' && v.trim().length >= min && v.length <= max && !RELLENO.test(v.normalize('NFKC').trim());
const esSha = (v) => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
const soloCampos = (o, permitidos) => esObj(o) && Object.keys(o).every((k) => permitidos.includes(k));

export const canon = (v) => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']'
  : esObj(v) ? '{' + Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}'
  : JSON.stringify(v ?? null);
export const sha256 = (t) => crypto.createHash('sha256').update(t, 'utf8').digest('hex');
export const hashDe = (v) => sha256(canon(v));

/** Hash del encargo completo sin las firmas: cualquier cambio posterior las invalida todas. */
export function hashEncargo(solicitud) {
  const { control, ...resto } = solicitud;
  const { firmas, ...ctl } = control || {};
  return hashDe({ ...resto, control: ctl });
}
/** La contraparte firma sobre las firmas de orquestador y ejecutor: su GO solo puede ser posterior a la delegación aceptada. */
export const hashContraparte = (encargoHash, firmas) => hashDe({ encargo: encargoHash, orquestador: firmas.orquestador ?? null, ejecutor: firmas.ejecutor ?? null });
export function hashMensaje(mensaje) { const { firma, ...resto } = mensaje; return hashDe(resto); }
export const textoFirma = (fase, rol, id, hash) => `GROWTHIA|${fase}|${rol}|${id}|${hash}`;
export function firmar(clavePrivadaPem, fase, rol, id, hash) {
  return crypto.sign(null, Buffer.from(textoFirma(fase, rol, id, hash)), clavePrivadaPem).toString('base64');
}
function clavePublica(pem) {
  const k = crypto.createPublicKey(String(pem).replace(/\\n/g, '\n'));
  if (k.asymmetricKeyType !== 'ed25519') throw new Error('la clave no es Ed25519');
  return k;
}
export const huellaClave = (pem) => crypto.createHash('sha256').update(clavePublica(pem).export({ type: 'spki', format: 'der' })).digest('hex');
export function firmaValida(pem, fase, rol, id, hash, firma) {
  try { return typeof firma === 'string' && crypto.verify(null, Buffer.from(textoFirma(fase, rol, id, hash)), clavePublica(pem), Buffer.from(firma, 'base64')); }
  catch { return false; }
}

/** Busca una identidad en el registro humano. Un nombre declarado no basta: exige alta de Miguel, clave única y rol. */
export function buscarIdentidad(nombre, roles, identidades, proyecto) {
  const filas = identidades.filter((r) => r.identidad && r.identidad === nombre);
  if (filas.length !== 1) return { error: filas.length ? `identidad ${nombre} duplicada en el registro` : `identidad ${nombre || '(vacía)'} no registrada` };
  const f = filas[0];
  if (f.estado !== 'ACTIVA') return { error: `identidad ${nombre} en estado ${f.estado}` };
  if (!HUMANOS_AUTORIZADOS.includes(f.registrada_por)) return { error: `identidad ${nombre} sin alta autorizada` };
  if (!roles.includes(f.rol)) return { error: `identidad ${nombre} tiene rol ${f.rol}, se exige ${roles.join(' o ')}` };
  if (!texto(f.controlador, 3)) return { error: `identidad ${nombre} sin controlador real declarado` };
  if (f.identidad.startsWith('DEMO-') && !String(proyecto).startsWith('DEMO-')) return { error: `identidad de prueba ${nombre} fuera de un proyecto DEMO-` };
  let huella; try { huella = huellaClave(f.clave_publica); } catch (e) { return { error: `clave pública de ${nombre} inválida` }; }
  const repetida = identidades.some((r) => { if (r === f || !r.identidad) return false; try { return huellaClave(r.clave_publica) === huella; } catch { return false; } });
  if (repetida) return { error: `la clave de ${nombre} también pertenece a otra identidad` };
  return { fila: f, huella };
}

const normControlador = (v) => String(v).normalize('NFKC').trim().toLowerCase();
/** Independencia: otra identidad, otra clave, otra sesión y otro controlador real que ejecutor y orquestador. */
function faltasIndependencia(quien, rev, sesionRev, otros) {
  const f = [];
  for (const [rotulo, o, sesion] of otros) {
    if (rev.fila.identidad === o.fila.identidad) f.push(`${quien} es el mismo ${rotulo}`);
    else if (rev.huella === o.huella) f.push(`${quien} usa la clave del ${rotulo}`);
    if (normControlador(rev.fila.controlador) === normControlador(o.fila.controlador)) f.push(`${quien} y el ${rotulo} tienen el mismo controlador real (${o.fila.controlador})`);
    if (sesionRev === sesion) f.push(`${quien} usa la sesión del ${rotulo}`);
  }
  return f;
}

export function revisarReferencias(refs, registro) {
  const f = [];
  if (!Array.isArray(refs) || refs.length < 1 || refs.length > 20) return ['se exige entre 1 y 20 referencias aprobadas'];
  const vistos = new Set();
  for (const r of refs) {
    if (!soloCampos(r, ['id', 'version', 'sha256']) || !texto(r.id, 3, 120) || !texto(r.version, 1, 60) || !esSha(r.sha256)) { f.push('referencia mal formada (id, version, sha256)'); continue; }
    if (vistos.has(r.id)) { f.push(`referencia ${r.id} repetida`); continue; }
    vistos.add(r.id);
    const vig = registro.filter((x) => x.ref_id === r.id && x.estado === 'APROBADA');
    if (vig.length !== 1) f.push(`referencia ${r.id} sin una única versión aprobada`);
    else if (!HUMANOS_AUTORIZADOS.includes(vig[0].aprobada_por)) f.push(`referencia ${r.id} sin aprobación autorizada`);
    else if (vig[0].version !== r.version || vig[0].sha256 !== r.sha256) f.push(`referencia ${r.id} ALTERADA: no coincide con la versión aprobada`);
  }
  if (!f.length) for (const tipo of ['REFERENCIA', 'INSTRUCCIONES', 'RESTRICCIONES'])
    if (!refs.some((r) => registro.some((x) => x.ref_id === r.id && x.estado === 'APROBADA' && x.tipo === tipo))) f.push(`falta fijar una referencia aprobada de tipo ${tipo}`);
  return f;
}

/** Clase de error: quita ids, números y hashes para reconocer el mismo fallo aunque cambie el detalle. */
export function huellaError(mensaje) {
  return sha256(String(mensaje).normalize('NFKC').toLowerCase().replace(/[0-9a-f]{8,}(-[0-9a-f]{4,})*/g, '#').replace(/\d+/g, '#').replace(/\s+/g, ' ').trim().slice(0, 300)).slice(0, 32);
}
/** Primer fallo: ABIERTO (exige corrección declarada). Segundo fallo equivalente: BLOQUEADO hasta que lo libere un humano. */
export function registrarFallo(mensaje, filas) {
  const huella = huellaError(mensaje), prev = filas.find((r) => r.huella_error === huella);
  const cuenta = prev && ['ABIERTO', 'BLOQUEADO'].includes(prev.estado) ? (prev.cuenta || 0) + 1 : 1;
  return { huella_error: huella, cuenta, estado: cuenta >= 2 ? 'BLOQUEADO' : 'ABIERTO', ultimo_error: String(mensaje).slice(0, 500) };
}
function faltasReincidencia(correccion, bloqueos) {
  const f = [], filas = bloqueos.filter((r) => r.huella_error);
  const bloqueado = filas.find((r) => r.estado === 'BLOQUEADO' || (r.estado === 'LIBERADO' && !HUMANOS_AUTORIZADOS.includes(r.liberado_por)));
  if (bloqueado) f.push(`método BLOQUEADO por error reincidente (${bloqueado.cuenta} veces): ${String(bloqueado.ultimo_error).slice(0, 120)}`);
  const abiertos = filas.filter((r) => r.estado === 'ABIERTO');
  if (abiertos.length) {
    const ok = soloCampos(correccion, ['error_previo', 'causa_raiz', 'cambio']) && abiertos.some((r) => r.ultima_solicitud === correccion.error_previo) && texto(correccion.causa_raiz, 20) && texto(correccion.cambio, 20);
    if (!ok) f.push(`hay un fallo previo sin corregir (${abiertos.map((r) => r.ultima_solicitud).join(', ')}): declarar correccion con error_previo, causa_raiz y cambio`);
  } else if (correccion !== null) f.push('correccion declarada sin un fallo previo abierto');
  return f;
}

const CAMPOS_CONTROL = ['clasificacion', 'ficha', 'metodo', 'referencias', 'orquestador', 'ejecutor', 'contraparte', 'revisor', 'excepcion_directa', 'correccion', 'emitido', 'vence', 'firmas'];
/** PRE_EXEC: nada se ejecuta si falta una sola condición. Devuelve el resultado por control. */
export function preExec({ solicitud, identidades = [], referencias = [], bloqueos = [], ahora = new Date() }) {
  const C = { C01: [], C02: [], C03: [], C04: [], C05: [], C06: [], C07: [], GATE: [] };
  const c = solicitud && solicitud.control;
  const fin = () => {
    const motivos = Object.entries(C).flatMap(([k, v]) => v.map((m) => `PRE_EXEC ${k}: ${m}`));
    return { go: motivos.length === 0, motivos, controles: Object.fromEntries(Object.entries(C).map(([k, v]) => [k, v.length ? 'NO-GO' : 'GO'])) };
  };
  if (!esObj(c)) { for (const k of Object.keys(C)) C[k].push('Gate omitido: falta el bloque control'); return fin(); }
  for (const k of Object.keys(c)) if (!CAMPOS_CONTROL.includes(k)) C.GATE.push(`campo de control no permitido: ${k}`);
  for (const k of CAMPOS_CONTROL) if (c[k] === undefined) C.GATE.push(`falta control.${k}`);
  const t = +ahora, em = Date.parse(c.emitido), ve = Date.parse(c.vence);
  if (Number.isNaN(em) || Number.isNaN(ve)) C.GATE.push('emitido y vence deben ser fechas ISO');
  else {
    if (em > t + DESFASE) C.GATE.push('Gate emitido en el futuro');
    if (ve <= t) C.GATE.push('Gate VENCIDO: la autorización anterior no se reutiliza');
    if (ve - em > VIGENCIA_MAX) C.GATE.push('el Gate no puede durar más de 24 horas');
  }
  const actor = (a, conSesion) => soloCampos(a, conSesion ? ['identidad', 'sesion'] : ['identidad']) && texto(a.identidad, 3, 60) && (!conSesion || texto(a.sesion, 6, 200));
  const hash = hashEncargo(solicitud), id = solicitud.id_solicitud, firmas = esObj(c.firmas) ? c.firmas : {};
  const cargar = (a, roles, ctl, rolFirma, hashFirma = hash) => {
    if (!actor(a, !!hashFirma)) { C[ctl].push(`${rolFirma.toLowerCase()}: declarar identidad${hashFirma ? ' y sesion' : ''}`); return null; }
    const r = buscarIdentidad(a.identidad, roles, identidades, solicitud.proyecto);
    if (r.error) { C[ctl].push(r.error); return null; }
    if (hashFirma && !firmaValida(r.fila.clave_publica, 'PRE_EXEC', rolFirma, id, hashFirma, firmas[rolFirma.toLowerCase()])) { C[ctl].push(`firma de ${rolFirma.toLowerCase()} ausente o inválida para este encargo`); return null; }
    return r;
  };
  const orq = cargar(c.orquestador, ['ORQUESTADOR'], 'C02', 'ORQUESTADOR');
  const eje = cargar(c.ejecutor, ['EJECUTOR', 'ORQUESTADOR'], 'C02', 'EJECUTOR');
  const con = cargar(c.contraparte, ['CONTRAPARTE'], 'C05', 'CONTRAPARTE', hashContraparte(hash, firmas));
  const rev = cargar(c.revisor, ['REVISOR'], 'C05', 'REVISOR', null); // designado aquí; firma al leer y al dictaminar
  // C01 clasificación
  const k = c.clasificacion;
  if (!soloCampos(k, ['complejidad', 'especialidad', 'responsable', 'justificacion_seleccion'])) C.C01.push('clasificacion ausente o con campos no permitidos');
  else {
    if (!['BAJA', 'MEDIA', 'ALTA'].includes(k.complejidad)) C.C01.push('complejidad debe ser BAJA, MEDIA o ALTA');
    if (!texto(k.especialidad, 3, 80)) C.C01.push('falta especialidad');
    if (!texto(k.justificacion_seleccion, 20, 500)) C.C01.push('justificar la selección del responsable');
    if (!c.ejecutor || k.responsable !== c.ejecutor.identidad) C.C01.push('el responsable clasificado no es el ejecutor que firma');
  }
  if (eje && k && !String(eje.fila.especialidades || '').split(',').map((x) => x.trim()).includes(k.especialidad)) C.C02.push(`el ejecutor no está registrado para la especialidad ${k.especialidad}`);
  // C02 y C06: delegación real, o ejecución directa excepcional justificada
  const directa = !!(eje && eje.fila.rol === 'ORQUESTADOR');
  if (orq && eje && !directa) {
    if (orq.huella === eje.huella) C.C02.push('delegación ficticia: misma clave para orquestador y ejecutor');
    if (c.orquestador.sesion === c.ejecutor.sesion) C.C02.push('delegación ficticia: orquestador y ejecutor comparten sesión');
  }
  if (directa && orq && eje.fila.identidad !== orq.fila.identidad) C.C06.push('la ejecución directa solo cabe al orquestador que firma');
  if (directa && !(soloCampos(c.excepcion_directa, ['justificacion', 'alternativa_descartada']) && texto(c.excepcion_directa.justificacion, 30, 1000) && texto(c.excepcion_directa.alternativa_descartada, 10, 500))) C.C06.push('ejecución directa del orquestador sin justificación previa');
  if (!directa && c.excepcion_directa !== null) C.C06.push('excepcion_directa debe ser null cuando hay delegación');
  // C03 método, recursos y gasto, con el verificador canónico existente
  const costo = esObj(solicitud.costos) ? solicitud.costos.monto_estimado : undefined;
  if (!soloCampos(c.metodo, ['nombre', 'recursos', 'alternativas_descartadas', 'costo_adicional', 'creditos']) || !texto(c.metodo.nombre, 5, 300)) C.C03.push('metodo ausente o con campos no permitidos');
  else {
    if (!Array.isArray(c.metodo.alternativas_descartadas) || !c.metodo.alternativas_descartadas.length || !c.metodo.alternativas_descartadas.every((x) => texto(x, 10, 500))) C.C03.push('declarar al menos una alternativa descartada con su motivo');
    if (!texto(c.metodo.recursos, 3, 500)) C.C03.push('declarar los recursos del método');
    const cr = c.metodo.creditos;
    if (!(soloCampos(cr, ['estado', 'estimados', 'control_alternativo']) && ((cr.estado === 'ESTIMADO' && Number.isFinite(cr.estimados) && cr.estimados >= 0) || (cr.estado === 'NO_VISIBLE' && texto(cr.control_alternativo, 5, 300))))) C.C03.push('declarar créditos: ESTIMADO con cifra, o NO_VISIBLE con control alternativo');
    if (c.metodo.costo_adicional !== costo) C.C03.push('GASTO: el costo del método no coincide con costos.monto_estimado');
  }
  if (!(costo <= PRESUPUESTO_ADICIONAL)) C.C03.push(`GASTO no autorizado: ${costo} supera el presupuesto adicional de ${PRESUPUESTO_ADICIONAL}`);
  const ev = evaluar(c.ficha, 'arranque');
  if (ev.estado !== 'GO') C.C03.push(`verificador canónico NO-GO: ${ev.faltan.join(', ')}`);
  else {
    if (c.ficha.id !== id || c.ficha.proyecto !== solicitud.proyecto) C.C03.push('la ficha corresponde a otro encargo');
    if (c.ficha.gastoAdicional !== (costo > 0)) C.C03.push('GASTO: la ficha no declara el gasto solicitado');
  }
  C.C04.push(...revisarReferencias(c.referencias, referencias));
  // C05 contraparte con veto previo y revisor planificado, ambos ajenos a quien ordena y a quien ejecuta
  const partes = [['ejecutor', eje, c.ejecutor && c.ejecutor.sesion], ['orquestador', orq, c.orquestador && c.orquestador.sesion]].filter((x) => x[1]);
  if (con) C.C05.push(...faltasIndependencia('la contraparte', con, c.contraparte.sesion, partes));
  if (rev) C.C05.push(...faltasIndependencia('el revisor', rev, null, partes));
  if (con && rev && (con.huella === rev.huella || con.fila.identidad === rev.fila.identidad)) C.C05.push('la contraparte que autoriza y el revisor que cierra comparten identidad o clave');
  C.C07.push(...faltasReincidencia(c.correccion, bloqueos));
  const r = fin();
  return { ...r, encargo_hash: hash, huella_revisor: rev ? rev.huella : null };
}

function revisorDelEncargo(m, enc, identidades, fase) {
  const f = [];
  if (!soloCampos(m.revisor, ['identidad', 'sesion']) || !texto(m.revisor.identidad, 3, 60) || !texto(m.revisor.sesion, 6, 200)) return { f: ['declarar revisor.identidad y revisor.sesion'] };
  const sol = enc.solicitud, c = sol.control;
  const r = buscarIdentidad(m.revisor.identidad, ['REVISOR'], identidades, sol.proyecto);
  if (r.error) return { f: [r.error] };
  if (m.revisor.identidad !== c.revisor.identidad) f.push('no es el revisor designado en PRE_EXEC');
  if (r.huella !== enc.huella_revisor) f.push('la clave del revisor cambió después de PRE_EXEC');
  if (!firmaValida(r.fila.clave_publica, fase, 'REVISOR', m.id_solicitud, hashMensaje(m), m.firma)) f.push('firma del revisor ausente o inválida');
  const otros = [['ejecutor', c.ejecutor], ['orquestador', c.orquestador]].map(([n, a]) => [n, identidades.find((x) => x.identidad === a.identidad), a.sesion])
    .filter((x) => x[1]).map(([n, fila, s]) => { let h = null; try { h = huellaClave(fila.clave_publica); } catch {} return [n, { fila, huella: h }, s]; });
  f.push(...faltasIndependencia('el revisor', r, m.revisor.sesion, otros));
  return { f };
}
/** Estado guardado del encargo: detecta cambios hechos directamente sobre las tablas. */
function faltasCustodia(enc, fila) {
  const f = [];
  if (!enc || !enc.solicitud) return ['no existe un encargo con PRE_EXEC aprobado para este id'];
  if (hashEncargo(enc.solicitud) !== enc.encargo_hash) f.push('el encargo guardado fue ALTERADO');
  if (!fila || fila.estado !== 'EN_REVISION') f.push(`el encargo no está en revisión (estado ${fila && fila.estado ? fila.estado : 'inexistente'})`);
  else if (sha256(String(fila.resultado)) !== enc.resultado_hash) f.push('el resultado guardado fue ALTERADO después de la ejecución');
  return f;
}
const fresco = (iso, ahora) => { const d = +ahora - Date.parse(iso); return d <= LECTURA_MAX && d >= -DESFASE; };

/** Lectura del resultado por el revisor (readback). Entrega un acuse de un solo uso que el dictamen debe citar. */
export function lecturaRevision({ mensaje: m, encargo, fila, identidades = [], ahora = new Date() }) {
  const f = [];
  if (!soloCampos(m, ['protocolo', 'tipo', 'id_solicitud', 'revisor', 'emitido', 'firma'])) f.push('mensaje de lectura con campos no permitidos');
  const cust = faltasCustodia(encargo, fila); f.push(...cust);
  if (encargo && encargo.solicitud) f.push(...revisorDelEncargo(m, encargo, identidades, 'LECTURA').f);
  if (!fresco(m.emitido, ahora)) f.push('lectura sin fecha vigente (15 minutos)');
  else if (encargo && encargo.lectura_emitida && Date.parse(m.emitido) <= Date.parse(encargo.lectura_emitida)) f.push('lectura REUTILIZADA');
  return { go: !f.length, motivos: f.map((x) => `LECTURA C05: ${x}`) };
}

const CAMPOS_DICTAMEN = ['protocolo', 'tipo', 'id_solicitud', 'revisor', 'decision', 'motivo', 'encargo_hash', 'resultado_hash', 'acuse', 'referencias', 'criterios', 'cierre', 'emitido', 'firma'];
const CAMPOS_CIERRE = ['evidenciaEjecucion', 'resultadoPruebas', 'resultadoAceptacion', 'estadoYRegistro', 'limitesYDesviaciones', 'criteriosCumplidos', 'evidenciaUsoSkill', 'revisionVisualAplica', 'revisionVisualCompleta', 'evidenciaRevisionVisual', 'auditoriaIndependienteAplica', 'auditoriaIndependienteConforme', 'evidenciaIndependencia'];
/** PRE_DELIVERY: el resultado solo se libera con un dictamen ACEPTAR válido. RECHAZAR también exige firma y lectura. */
export function preDelivery({ mensaje: m, encargo, fila, identidades = [], referencias = [], ahora = new Date() }) {
  const f = [];
  const fin = () => ({ go: !f.length, motivos: f.map((x) => `PRE_DELIVERY ${x}`), decision: f.length ? 'NO-GO' : m.decision });
  if (!soloCampos(m, CAMPOS_DICTAMEN)) { f.push('C05: dictamen con campos no permitidos'); return fin(); }
  const cust = faltasCustodia(encargo, fila);
  f.push(...cust.map((x) => `C04: ${x}`));
  if (!encargo || !encargo.solicitud) return fin();
  f.push(...revisorDelEncargo(m, encargo, identidades, 'DICTAMEN').f.map((x) => `C05: ${x}`));
  if (!fresco(m.emitido, ahora)) f.push('C05: dictamen sin fecha vigente (15 minutos)');
  if (!['ACEPTAR', 'RECHAZAR'].includes(m.decision)) f.push('C05: decision debe ser ACEPTAR o RECHAZAR');
  if (!texto(m.motivo, 20, 2000)) f.push('C05: falta el motivo del dictamen');
  if (!encargo.acuse || m.acuse !== encargo.acuse) f.push('C05: sin acuse de lectura vigente: el revisor no acreditó haber leído el resultado');
  if (m.encargo_hash !== encargo.encargo_hash) f.push('C04: el dictamen cita otro encargo');
  if (m.resultado_hash !== encargo.resultado_hash) f.push('C04: el dictamen cita otro resultado');
  if (m.decision === 'RECHAZAR') return fin();
  const c = encargo.solicitud.control;
  if (canon(m.referencias) !== canon(c.referencias)) f.push('C04: las referencias del dictamen no son las aprobadas en PRE_EXEC');
  f.push(...revisarReferencias(c.referencias, referencias).map((x) => `C04: ${x}`));
  // Evidencia verificable: cada criterio cita un hash que el propio gate custodia
  const conocidos = new Set([encargo.resultado_hash, encargo.encargo_hash, ...c.referencias.map((r) => r.sha256)]);
  const esperados = encargo.solicitud.criterios_aceptacion, crit = Array.isArray(m.criterios) ? m.criterios : [];
  if (!crit.length) f.push('C05: CIERRE SIN EVIDENCIA: no hay criterios evaluados');
  else if (crit.length !== esperados.length || esperados.some((e) => crit.filter((x) => esObj(x) && x.criterio === e).length !== 1)) f.push('C05: el dictamen no cubre exactamente los criterios de aceptación');
  for (const x of crit) {
    if (!soloCampos(x, ['criterio', 'cumple', 'evidencia'])) { f.push('C05: criterio mal formado'); continue; }
    if (x.cumple !== true) f.push(`C05: criterio no cumplido: ${String(x.criterio).slice(0, 80)}`);
    if (!soloCampos(x.evidencia, ['descripcion', 'sha256']) || !texto(x.evidencia.descripcion, 10, 1000) || !conocidos.has(x.evidencia.sha256)) f.push(`C05: CIERRE SIN EVIDENCIA verificable en: ${String(x.criterio).slice(0, 80)}`);
  }
  if (!soloCampos(m.cierre, CAMPOS_CIERRE)) f.push('C05: bloque de cierre ausente o con campos no permitidos');
  else {
    const ev = evaluar({ ...c.ficha, ...m.cierre }, 'cierre');
    if (ev.estado !== 'GO') f.push(`C05: verificador canónico NO-GO: ${ev.faltan.join(', ')}`);
    if (m.cierre.auditoriaIndependienteAplica !== true) f.push('C05: la revisión independiente no es dispensable');
  }
  return fin();
}

/** Bitácora encadenada: cada eslabón fija el anterior; borrar o editar filas rompe la cadena. */
const datosEslabon = (e) => ({ seq: e.seq, request_id: e.request_id, transicion: e.transicion, actor: e.actor, sesion: e.sesion, datos_hash: e.datos_hash, previo: e.previo, execution_id: e.execution_id, fecha: e.fecha });
export function eslabon(ultimo, { request_id, transicion, actor, sesion, datos, execution_id, fecha }) {
  const e = { seq: ((ultimo && ultimo.seq) || 0) + 1, request_id: request_id || '', transicion, actor: actor || 'gate', sesion: sesion || '', datos_hash: hashDe(datos ?? null), previo: (ultimo && ultimo.hash) || 'GENESIS', execution_id: String(execution_id), fecha };
  return { ...e, hash: hashDe(datosEslabon(e)) };
}
export function verificarCadena(filas) {
  const orden = [...filas].sort((a, b) => a.seq - b.seq), fallas = [];
  let previo = null;
  for (const e of orden) {
    if (e.seq !== (previo ? previo.seq : 0) + 1) fallas.push(`secuencia rota en ${e.seq}`);
    if (e.previo !== (previo ? previo.hash : 'GENESIS')) fallas.push(`enlace roto en ${e.seq}`);
    if (e.hash !== hashDe(datosEslabon(e))) fallas.push(`fila ${e.seq} alterada`);
    previo = e;
  }
  return { ok: !fallas.length, total: orden.length, fallas };
}
/** Un caso solo cuenta como real si Miguel marcó la autorización REAL y no usa datos ficticios, proyecto DEMO- ni canal de prueba. */
export function claseCaso(autorizacion, solicitud, canal) {
  return autorizacion.clase === 'REAL' && HUMANOS_AUTORIZADOS.includes(autorizacion.aprobado_por) && solicitud.alcance !== 'datos_ficticios'
    && !solicitud.proyecto.startsWith('DEMO-') && canal !== 'prueba_local' ? 'REAL' : 'SIMULACION';
}
//@@fin
