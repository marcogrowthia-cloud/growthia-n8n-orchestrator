#!/usr/bin/env node
// Arma el borrador de encargo a partir de las hojas Atenciones y Cobros exportadas a CSV. Se ejecuta en el equipo de Miguel.
// Quita nombres, teléfonos, observaciones y todo lo que la conciliación no usa ANTES de que un chat vea los datos.
//   node preparar_conciliacion.mjs --atenciones atenciones.csv --cobros cobros.csv --desde 2026-12-01 --hasta 2026-12-31 --auth AUT-... --referencias refs.json --salida borrador.json
// Opcional: --corte AAAA-MM-DD (hoy)  --proyecto JAZONE  --alcance datos_ficticios (solo pruebas)
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROTOCOLO } from './nucleo.mjs';
import { validarConciliacion, esFecha } from './conciliacion.mjs';
export function csv(t) { // RFC 4180: comillas, comas y saltos de línea dentro de celdas
  const filas = []; let f = [], c = '', q = false; t = t.replace(/^\uFEFF/, '');
  for (let i = 0; i < t.length; i++) { const x = t[i];
    if (q) { if (x === '"' && t[i + 1] === '"') { c += '"'; i++; } else if (x === '"') q = false; else c += x; }
    else if (x === '"') q = true; else if (x === ',') { f.push(c); c = ''; } else if (x === '\n') { f.push(c.replace(/\r$/, '')); filas.push(f); f = []; c = ''; } else c += x; }
  if (c || f.length) { f.push(c.replace(/\r$/, '')); filas.push(f); }
  const [cab, ...r] = filas; if (!cab) throw new Error('archivo vacío');
  return r.filter((y) => y.some((z) => z.trim())).map((y) => Object.fromEntries(cab.map((k, i) => [k.trim(), (y[i] ?? '').trim()])));
}
export function pesos(v, donde) { // 28000, 28.000, $28.000 y -5.000. Lo ambiguo se detiene: no se adivina
  const x = v.replace(/[$\s]/g, ''); if (x === '') return null;
  if (/^-?\d+$/.test(x)) return Number(x); if (/^-?\d{1,3}(\.\d{3})+$/.test(x)) return Number(x.replaceAll('.', ''));
  throw new Error(`${donde}: importe "${v}" no reconocido`);
}
export function fecha(v, donde) {
  const m = v.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/), x = m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : v.slice(0, 10);
  if (!esFecha(x)) throw new Error(`${donde}: fecha "${v}" no reconocida`); return x;
}
const exigir = (l, cols, hoja) => { for (const k of cols) if (l.length && !(k in l[0])) throw new Error(`${hoja}: falta la columna ${k}`); };
export function parametros(at, co, { desde, hasta, corte }) {
  exigir(at, ['atencion_id', 'fecha', 'venta_neta', 'costo_real'], 'Atenciones'); exigir(co, ['cobro_id', 'atencion_id', 'fecha', 'importe', 'comprobante'], 'Cobros');
  const atenciones = at.map((x, i) => ({ id: x.atencion_id, fecha: fecha(x.fecha, `Atenciones fila ${i + 2}`), venta_neta: pesos(x.venta_neta, `Atenciones fila ${i + 2}`), costo: pesos(x.costo_real, `Atenciones fila ${i + 2}`) })).filter((x) => x.fecha >= desde && x.fecha <= hasta);
  const ids = new Set(atenciones.map((x) => x.id)), todas = new Set(at.map((x) => x.atencion_id));
  // Entran los cobros de las atenciones del periodo, y los del periodo que no apuntan a ninguna atención existente
  const cobros = co.map((x, i) => ({ id: x.cobro_id, atencion_id: x.atencion_id || null, fecha: fecha(x.fecha, `Cobros fila ${i + 2}`), importe: pesos(x.importe, `Cobros fila ${i + 2}`), con_comprobante: x.comprobante !== '' }))
    .filter((x) => ids.has(x.atencion_id) || (!todas.has(x.atencion_id) && x.fecha >= desde && x.fecha <= hasta));
  const p = { moneda: 'CLP', desde, hasta, corte, atenciones, cobros }, e = []; validarConciliacion(p, e); if (e.length) throw new Error(e.slice(0, 5).join('; ')); return p;
}
export function borrador(p, { proyecto, auth, alcance, referencias }) {
  const t = Date.now(), iso = (d) => new Date(t + d).toISOString(), id = `GRW-${iso(0).slice(0, 10).replaceAll('-', '')}-${randomBytes(4).toString('hex').toUpperCase()}`, objetivo = `Conciliar atenciones y cobros de JazOne entre ${p.desde} y ${p.hasta}`;
  return { protocolo: PROTOCOLO, id_solicitud: id, proyecto, fecha_creacion: iso(-1000), objetivo, workflow: 'conciliacion_cobros', parametros: p, alcance,
    criterios_aceptacion: ['Los totales de venta neta, cobrado y diferencia coinciden con el recálculo', 'Cada atención aparece una vez con el estado que le corresponde', 'Cada alerta se justifica con un dato de los parámetros y no falta ninguna'],
    autorizacion: { auth_id: auth }, costos: { monto_estimado: 0, moneda: 'CLP' }, expira: iso(6 * 864e5), estado: 'PENDIENTE',
    control: { clasificacion: { complejidad: 'BAJA', especialidad: 'automatizacion', justificacion_seleccion: 'Cálculo determinista de solo lectura, cubierto por la especialidad registrada' },
      ficha: { id, fecha: iso(0), proyecto, objetivo, destinatario: 'Miguel', fuentes: 'Hojas Atenciones y Cobros exportadas a CSV, sin datos personales', inventario: 'Operación conciliacion_cobros publicada en n8n', alternativas: 'Revisión manual en la planilla', herramienta: 'n8n', modelo: 'Sin modelo de IA', metodo: 'Cálculo determinista en n8n', costo: '0 CLP', criterios: 'Los de la solicitud', evidenciaDisponibilidad: 'Workflow publicado y activo en n8n local',
        skillPertinente: false, activacionRequerida: false, recursoCriticoDisponible: true, gastoAdicional: false, gastoAutorizado: false, evidenciaAutorizacion: auth, conformidadMarco: true },
      metodo: { nombre: 'Conciliación determinista en n8n', recursos: 'n8n local', alternativas_descartadas: ['Revisión manual en la planilla: más lenta y sin trazabilidad'], costo_adicional: 0, creditos: { estado: 'ESTIMADO', estimados: 0 } },
      referencias: referencias.map((r) => ({ id: r.ref_id, version: r.version, sha256: r.sha256 })), correccion: null } };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = {}; for (let i = 2; i < process.argv.length; i += 2) a[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
  try {
    for (const k of ['atenciones', 'cobros', 'desde', 'hasta', 'auth', 'referencias', 'salida']) if (!a[k]) throw new Error(`falta --${k}`);
    const corte = a.corte || new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10), leer = (f) => readFileSync(f, 'utf8');
    const p = parametros(csv(leer(a.atenciones)), csv(leer(a.cobros)), { desde: a.desde, hasta: a.hasta, corte });
    const b = borrador(p, { proyecto: a.proyecto || 'JAZONE', auth: a.auth, alcance: a.alcance || 'datos_seudonimizados', referencias: JSON.parse(leer(a.referencias)) });
    writeFileSync(a.salida, JSON.stringify(b, null, 1)); console.log(`${b.id_solicitud}: ${p.atenciones.length} atenciones y ${p.cobros.length} cobros, sin datos personales`);
  } catch (e) { console.error('NO-GO: ' + e.message); process.exit(1); }
}
