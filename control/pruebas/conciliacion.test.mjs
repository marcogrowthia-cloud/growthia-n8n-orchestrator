// Conciliación, preparación de datos y reglas de alcance del gate. Datos sintéticos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { validarConciliacion, conciliar } from '../conciliacion.mjs';
import { csv, pesos, fecha, parametros, borrador } from '../preparar_conciliacion.mjs';
import { claseCaso } from '../nucleo.mjs';
import * as X from './datos_conciliacion.mjs';
const P = parametros(csv(X.ATENCIONES), csv(X.COBROS), X.PERIODO), errores = (p) => { const e = []; validarConciliacion(p, e); return e.join(' | '); };
const REFS = [{ ref_id: 'REF-X', tipo: 'REFERENCIA', version: 'v1', sha256: 'a'.repeat(64) }];

test('preparar: quita datos personales y conserva solo lo que se usa', () => {
  const t = JSON.stringify(borrador(P, { proyecto: 'JAZONE', auth: 'AUT-X-0001', alcance: 'datos_seudonimizados', referencias: REFS }));
  for (const x of ['Ficticia', '569', 'CLI-', 'hola', 'C-1"']) assert.ok(!t.includes(x), x);
  assert.deepEqual(Object.keys(P.atenciones[0]), ['id', 'fecha', 'venta_neta', 'costo']); });
test('preparar: periodo, cobros de atenciones del periodo y cobros sin atención', () => {
  assert.equal(P.atenciones.length, 4); assert.deepEqual(P.cobros.map((c) => c.id), [1, 2, 3, 4, 6].map(X.C)); assert.equal(P.atenciones[1].fecha, '2026-12-02'); assert.equal(P.atenciones[1].venta_neta, 28000); });
test('preparar: importes y fechas ambiguos se detienen', () => {
  assert.equal(pesos('$28.000', ''), 28000); assert.equal(pesos('', ''), null); for (const v of ['28,5', '28.00', 'abc', '1.0000']) assert.throws(() => pesos(v, 'x'), /no reconocido/);
  assert.equal(fecha('3/12/2026', ''), '2026-12-03'); for (const v of ['31/02/2026', '', '12-2026']) assert.throws(() => fecha(v, 'x'), /no reconocida/); });
test('conciliar: estados, totales y alertas esperados a mano', () => {
  const r = conciliar(P); assert.deepEqual(r.por_estado, { CONCILIADA: 2, DIFERENCIA: 1, SIN_COBRO: 1, SIN_VENTA: 0 });
  assert.deepEqual(r.totales, { atenciones: 4, cobros: 5, venta_neta: 106000, cobrado: 53028, cobrado_sin_atencion: 5000, diferencia: -52972 });
  assert.deepEqual(r.alertas.map((x) => [x.tipo, x.id]), [['COBRO_SIN_ATENCION', X.C(6)], ['FECHA_FUTURA', X.A(4)], ['FECHA_FUTURA', X.C(4)], ['POSIBLE_ERROR_DE_UNIDAD', X.C(3)], ['SIN_COMPROBANTE', X.C(4)], ['SIN_COSTO', X.A(2)]]); });
test('conciliar: ids repetidos se avisan', () => { const q = { ...P, cobros: [...P.cobros, P.cobros[0]] }; assert.ok(conciliar(q).alertas.some((x) => x.tipo === 'ID_REPETIDO')); });
test('validar: rechaza nombres, campos extra, ids libres, decimales y fechas fuera de periodo', () => {
  assert.equal(errores(P), ''); const con = (c) => errores({ ...P, atenciones: [{ ...P.atenciones[0], ...c }] });
  assert.match(con({ nombre: 'Ana' }), /no permitidos/); assert.match(con({ id: 'Ana Pérez' }), /inválidos/); assert.match(con({ venta_neta: 1.5 }), /inválidos/); assert.match(con({ fecha: '2025-01-01' }), /fuera del periodo/); assert.match(errores({ ...P, comando: 'x' }), /exactamente/); });
// El gate publicado, con metadatos de Drive simulados: comprueba reglas, no una lectura real de Drive
const js = JSON.parse(readFileSync(new URL('../../workflows/fase2/GROWTHIA-MC11-GATE-002.json', import.meta.url), 'utf8')).nodes.find((n) => n.name === 'Validar solicitud').parameters.jsCode;
const MARCO = js.match(/ORIGENES_DRIVE = \['([^']+)'\]/)[1];
const gate = (s, canal) => new Function('$input', 'require', js)({ first: () => ({ json: { solicitud: s, meta: canal === 'drive' ? { canal, creado_por: MARCO, modificado_por: MARCO, mime: 'application/json' } : { canal } } }) }, createRequire(import.meta.url))[0].json.errores.join(' | ');
test('gate: datos seudonimizados solo en conciliación, por Drive y fuera de DEMO-', () => {
  const b = (c = {}) => ({ ...borrador(P, { proyecto: 'JAZONE', auth: 'AUT-X-0001', alcance: 'datos_seudonimizados', referencias: REFS }), ...c });
  assert.equal(gate(b(), 'drive'), ''); assert.match(gate(b(), 'prueba_local'), /solo por Drive/); assert.match(gate(b({ proyecto: 'DEMO-X' }), 'drive'), /fuera de proyectos DEMO/);
  assert.match(gate(b({ alcance: 'datos_reales' }), 'drive'), /alcance no permitido/);
  assert.match(gate(b({ workflow: 'resumen_ventas', parametros: { moneda: 'CLP', items: [{ sku: 'A', cantidad: 1, precio_unitario: 1 }] } }), 'drive'), /alcance no permitido/);
  assert.match(gate(b({ workflow: 'constructor' }), 'drive'), /Workflow no permitido/); });
test('clase REAL solo con autorización REAL de Miguel, y nunca con datos ficticios o canal de prueba', () => {
  const a = { clase: 'REAL', aprobado_por: 'Miguel' }, s = { proyecto: 'JAZONE', alcance: 'datos_seudonimizados' };
  assert.equal(claseCaso(a, s, 'drive'), 'REAL'); for (const [x, y, z] of [[{ ...a, clase: undefined }, s, 'drive'], [{ ...a, aprobado_por: 'Marco' }, s, 'drive'], [a, { ...s, alcance: 'datos_ficticios' }, 'drive'], [a, s, 'prueba_local'], [a, { ...s, proyecto: 'DEMO-X' }, 'drive']]) assert.equal(claseCaso(x, y, z), 'SIMULACION'); });
