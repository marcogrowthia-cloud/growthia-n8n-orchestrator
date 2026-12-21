// Identidades y encargos SINTÉTICOS para pruebas. Prefijo DEMO-: el gate las rechaza fuera de proyectos DEMO-.
// No representan a Marco, a Andrés ni a ninguna revisión real, y nunca cuentan como casos reales.
import { generateKeyPairSync } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as N from '../nucleo.mjs';
const PARTES = [['DEMO-ORQUESTADOR', 'ORQUESTADOR', 'demo-entidad-a'], ['DEMO-EJECUTOR', 'EJECUTOR', 'demo-entidad-b'], ['DEMO-CONTRAPARTE', 'CONTRAPARTE', 'demo-entidad-c'], ['DEMO-REVISOR', 'REVISOR', 'demo-entidad-c'], ['DEMO-REVISOR-2', 'REVISOR', 'demo-entidad-d'],
  ['DEMO-EJECUTOR-ALIAS', 'REVISOR', 'demo-entidad-b']]; // el mismo ejecutor con otro nombre, otra clave y rol de revisor
export function crearPartes(archivo) {
  if (archivo && existsSync(archivo)) return JSON.parse(readFileSync(archivo, 'utf8'));
  const p = PARTES.map(([identidad, rol, controlador]) => { const k = generateKeyPairSync('ed25519');
    return { identidad, rol, controlador, especialidades: 'automatizacion', clave_publica: k.publicKey.export({ type: 'spki', format: 'pem' }), privada: k.privateKey.export({ type: 'pkcs8', format: 'pem' }) }; });
  if (archivo) { mkdirSync(dirname(archivo), { recursive: true }); writeFileSync(archivo, JSON.stringify(p), { mode: 0o600 }); }
  return p;
}
export const filasIdentidad = (p) => p.map(({ privada, ...x }) => ({ ...x, estado: 'ACTIVA', registrada_por: 'Miguel' }));
export const REFS = [['DEMO-REF-MAESTRO', 'REFERENCIA'], ['DEMO-REF-INSTRUCCIONES', 'INSTRUCCIONES'], ['DEMO-REF-RESTRICCIONES', 'RESTRICCIONES']].map(([ref_id, tipo]) => ({ ref_id, tipo, version: 'v1', sha256: N.sha256('contenido sintético ' + ref_id), estado: 'APROBADA', aprobada_por: 'Miguel' }));
export const privada = (p, id) => p.find((x) => x.identidad === id).privada;
export function solicitudBase(id, extra = {}) {
  const t = Date.now(), iso = (d) => new Date(t + d).toISOString();
  return { protocolo: N.PROTOCOLO, id_solicitud: id, proyecto: 'DEMO-PRUEBAS', fecha_creacion: iso(-60e3), objetivo: 'Resumen de ventas ficticias para validar el orquestador', workflow: 'resumen_ventas',
    parametros: { moneda: 'CLP', iva_pct: 19, items: [{ sku: 'A-001', cantidad: 3, precio_unitario: 1500 }, { sku: 'B-002', cantidad: 1, precio_unitario: 9990 }] }, alcance: 'datos_ficticios',
    criterios_aceptacion: ['Total calculado con IVA 19%', 'Resultado registrado'], autorizacion: { auth_id: 'AUT-DEMO-PRUEBAS-01' }, costos: { monto_estimado: 0, moneda: 'CLP' }, expira: iso(12 * 3600e3), estado: 'PENDIENTE', ...extra };
}
export function conControl(s, cambios = {}) {
  const t = Date.now(), costo = s.costos?.monto_estimado ?? 0;
  return { ...s, control: {
    clasificacion: { complejidad: 'BAJA', especialidad: 'automatizacion', responsable: 'DEMO-EJECUTOR', justificacion_seleccion: 'Cálculo determinista que cubre la especialidad registrada' },
    ficha: { id: s.id_solicitud, fecha: new Date(t).toISOString(), proyecto: s.proyecto, objetivo: 'Validar el flujo con datos ficticios', destinatario: 'Prueba interna', fuentes: 'Datos sintéticos del repositorio', inventario: 'Workflows publicados en n8n', alternativas: 'Planilla manual', herramienta: 'n8n', modelo: 'Sin modelo de IA', metodo: 'Nodo Code determinista', costo: `${costo} CLP`, criterios: 'Los de la solicitud', responsable: 'DEMO-EJECUTOR', evidenciaDisponibilidad: 'Workflow publicado y activo',
      skillPertinente: false, activacionRequerida: false, recursoCriticoDisponible: true, gastoAdicional: costo > 0, gastoAutorizado: costo > 0, evidenciaAutorizacion: 'AUT de la solicitud', conformidadMarco: true },
    metodo: { nombre: 'Cálculo determinista en n8n', recursos: 'n8n local', alternativas_descartadas: ['Planilla manual: más lenta y sin trazabilidad'], costo_adicional: costo, creditos: { estado: 'ESTIMADO', estimados: 0 } },
    referencias: REFS.map((r) => ({ id: r.ref_id, version: r.version, sha256: r.sha256 })),
    orquestador: { identidad: 'DEMO-ORQUESTADOR', sesion: 'sesion-orquestador-1' }, ejecutor: { identidad: 'DEMO-EJECUTOR', sesion: 'sesion-ejecutor-1' },
    contraparte: { identidad: 'DEMO-CONTRAPARTE', sesion: 'sesion-contraparte-1' }, revisor: { identidad: 'DEMO-REVISOR' },
    excepcion_directa: null, correccion: null, emitido: new Date(t - 30e3).toISOString(), vence: new Date(t + 3600e3).toISOString(), ...cambios } };
}
/** Firma con las claves de las identidades declaradas (o las que se indiquen, para simular suplantaciones). */
export function firmarEncargo(s, p, claves = {}) {
  const c = s.control, h = N.hashEncargo(s), k = (rol, id) => privada(p, claves[rol] || id), f = {};
  f.orquestador = N.firmar(k('orquestador', c.orquestador.identidad), 'PRE_EXEC', 'ORQUESTADOR', s.id_solicitud, h);
  f.ejecutor = N.firmar(k('ejecutor', c.ejecutor.identidad), 'PRE_EXEC', 'EJECUTOR', s.id_solicitud, h);
  f.contraparte = N.firmar(k('contraparte', c.contraparte.identidad), 'PRE_EXEC', 'CONTRAPARTE', s.id_solicitud, N.hashContraparte(h, f));
  c.firmas = f; return s;
}
export const encargo = (id, p, { extra, control, claves } = {}) => firmarEncargo(conControl(solicitudBase(id, extra), control), p, claves);
export function firmarMensaje(m, p, fase, clave) { const x = { ...m }; delete x.firma; x.firma = N.firmar(privada(p, clave || m.revisor.identidad), fase, 'REVISOR', m.id_solicitud, N.hashMensaje(x)); return x; }
export const lectura = (id, p, { revisor = 'DEMO-REVISOR', sesion = 'sesion-revisor-1', clave, emitido } = {}) =>
  firmarMensaje({ protocolo: N.PROTOCOLO, tipo: 'LECTURA_REVISION', id_solicitud: id, revisor: { identidad: revisor, sesion }, emitido: emitido || new Date().toISOString() }, p, 'LECTURA', clave);
/** `rev` es el bloque "revision" que devuelve la lectura. */
export function dictamen(id, rev, p, { cambios = {}, revisor = 'DEMO-REVISOR', sesion = 'sesion-revisor-1', clave } = {}) {
  return firmarMensaje({ protocolo: N.PROTOCOLO, tipo: 'DICTAMEN', id_solicitud: id, revisor: { identidad: revisor, sesion }, decision: 'ACEPTAR', motivo: 'Resultado recalculado contra los parámetros de la solicitud',
    encargo_hash: rev.encargo_hash, resultado_hash: rev.resultado_hash, acuse: rev.acuse, referencias: rev.referencias,
    criterios: rev.criterios_aceptacion.map((criterio) => ({ criterio, cumple: true, evidencia: { descripcion: 'Resultado leído y recalculado', sha256: rev.resultado_hash } })),
    cierre: { evidenciaEjecucion: rev.resultado_hash, resultadoPruebas: 'Recalculado y coincide', resultadoAceptacion: 'Conforme con los criterios', estadoYRegistro: 'Bitácora encadenada', limitesYDesviaciones: 'Datos ficticios, no es caso real', criteriosCumplidos: true, revisionVisualAplica: false, auditoriaIndependienteAplica: true, auditoriaIndependienteConforme: true, evidenciaIndependencia: 'Clave, sesión y controlador distintos' },
    emitido: new Date().toISOString(), ...cambios }, p, 'DICTAMEN', clave);
}
// CLI para las pruebas en Python: lee {solicitud, control, claves} por stdin y devuelve la solicitud firmada
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const e = JSON.parse(readFileSync(0, 'utf8')), p = crearPartes(process.argv[2]);
  console.log(JSON.stringify(e.filas ? { identidades: filasIdentidad(p), referencias: REFS } : firmarEncargo(conControl(e.solicitud, e.control), p, e.claves)));
}
