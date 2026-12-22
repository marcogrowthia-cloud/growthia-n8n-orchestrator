// Conciliación de JazOne con CSV SINTÉTICOS: preparar, auditar en cruz, ejecutar en n8n, dictaminar y entregar. No cuenta como caso real.
// Uso: node tests/test_conciliacion.mjs <url> <secrets> <salida.json>   (después de test_gate.py y test_cruzada.mjs: siembran la autorización y las identidades DEMO-)
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as D from '../control/pruebas/demo.mjs';
import * as X from '../control/pruebas/datos_conciliacion.mjs';
const [url, SEC, OUT] = process.argv.slice(2), T = mkdtempSync(join(tmpdir(), 'concilia-')), CARP = join(T, 'casos'), R = [], sec = (f) => readFileSync(join(SEC, f), 'utf8').trim();
// AUT-DEMO-CONCILIA la siembra test_gate.py con clase REAL a propósito: con canal de prueba y datos ficticios debe quedar igualmente como SIMULACION
const AUT = 'AUT-DEMO-CONCILIA', PROY = 'DEMO-CONCILIA';
const script = (n, a, stdin = '') => { const x = spawnSync(process.execPath, [fileURLToPath(new URL(`../control/${n}`, import.meta.url)), ...a], { input: stdin + '\n', encoding: 'utf8' }); return { ok: x.status === 0, txt: (x.stdout + x.stderr).trim() }; };
const cruzada = (cmd, o, stdin) => script('cruzada.mjs', [cmd, ...Object.entries({ url, secrets: resolve(SEC), carpeta: CARP, prefijo: 'DEMO-', ...o }).flatMap(([k, v]) => [`--${k}`, v])], stdin);
const ver = (prueba, ok, detalle) => { R.push({ prueba, ok: !!ok, detalle }); console.log(`${ok ? 'OK ' : 'FALLA'} | ${prueba} | ${String(detalle).split('\n').at(-1).slice(0, 220)}`); };
const f = (n, x) => { const p = join(T, n); writeFileSync(p, typeof x === 'string' ? x : JSON.stringify(x)); return p; };
{
  const sal = join(T, 'borrador.json'), P = X.PERIODO, base = ['--atenciones', f('a.csv', X.ATENCIONES), '--cobros', f('c.csv', X.COBROS), '--desde', P.desde, '--hasta', P.hasta, '--corte', P.corte, '--auth', AUT, '--proyecto', PROY, '--referencias', f('r.json', D.REFS), '--salida', sal];
  const p = script('preparar_conciliacion.mjs', [...base, '--alcance', 'datos_ficticios']); ver('J1 Preparar borrador desde CSV', p.ok && !/Ficticia|\+569|CLI-/.test(readFileSync(sal, 'utf8')), p.txt);
  const id = JSON.parse(readFileSync(sal, 'utf8')).id_solicitud;
  const opinar = (n, cambios = {}) => { const t = readFileSync(join(CARP, id, `${n}-para-andres.txt`), 'utf8'), o = JSON.parse(t.slice(t.indexOf('{'), t.indexOf('\nDATOS\n'))); o.decision = 'GO'; o.motivo = 'Opinión sintética de prueba, recalculada desde los parámetros'; o.criterios.forEach((c) => { c.cumple = true; c.comprobacion = 'Recalculado desde los parámetros'; }); return f(`o${n}.json`, { ...o, ...cambios }); };
  let r = cruzada('encargo', { archivo: sal, circuito: 'claude', 'chat-marco': 'marco-concilia', 'chat-ejecutor': 'ejecutor-concilia', 'chat-andres': 'andres-concilia' }); ver('J2 Encargo en circuito claude', r.ok, r.txt);
  r = cruzada('autorizar', { id, opinion: opinar(1) }, 'AUTORIZO'); ver('J3 Ejecuta en n8n y retiene', r.ok && /retenido/.test(r.txt), r.txt);
  r = cruzada('revisar', { id, 'chat-miguel': 'miguel-equipo-local' }); ver('J4 Lectura del resultado', r.ok, r.txt);
  const x = JSON.parse(readFileSync(join(CARP, id, 'lectura.json'), 'utf8')).resultado, t = x.totales, e = x.por_estado;
  ver('J5 Resultado igual al calculado a mano', t.venta_neta === 106000 && t.cobrado === 53028 && t.diferencia === -52972 && e.CONCILIADA === 2 && e.DIFERENCIA === 1 && e.SIN_COBRO === 1 && x.alertas.length === 6, JSON.stringify({ t, e, alertas: x.alertas.length }));
  r = cruzada('dictaminar', { id, opinion: opinar(2) }, 'ACEPTO'); ver('J6 Entrega con firma de Miguel', r.ok && /ENTREGADA/.test(r.txt), r.txt);
  const fila = JSON.parse(readFileSync(join(CARP, id, 'respuesta-dictamen.json'), 'utf8')).evidencias; ver('J7 Aun con autorización REAL, queda como SIMULACION', fila && fila.clase === 'SIMULACION', fila && fila.clase);
  const s = JSON.parse(readFileSync(join(CARP, id, 'solicitud-firmada.json'), 'utf8')); s.id_solicitud = s.id_solicitud.slice(0, 13) + 'REALPRUEBA'; s.alcance = 'datos_seudonimizados'; s.proyecto = 'JAZONE';
  const y = await (await fetch(`${url}/webhook/growthia-orq-pruebas`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-GrowthIA-Token': sec('webhook_pruebas.token') }, body: JSON.stringify({ solicitud: s }) })).json(); ver('J8 Datos reales por el canal de prueba', y.estado === 'RECHAZADA' && /solo por Drive/.test(y.errores.join()), (y.errores || []).join('; '));
}
writeFileSync(OUT, JSON.stringify(R, null, 1)); const n = R.filter((z) => z.ok).length; console.log(`${n}/${R.length} como se esperaba`); process.exit(n === 8 ? 0 : 1);
