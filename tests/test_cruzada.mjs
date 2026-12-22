// Auditoría cruzada de punta a punta con la herramienta real, en n8n aislado. Las opiniones de Andrés son SINTÉTICAS:
// acreditan el mecanismo, no una revisión hecha por GPT ni por Claude.
// Uso: node tests/test_cruzada.mjs <url> <secrets> <salida.json>   (después de tests/test_gate.py)
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import * as N from '../control/nucleo.mjs';
import * as D from '../control/pruebas/demo.mjs';
const [url, SEC, OUT] = process.argv.slice(2), T = mkdtempSync(join(tmpdir(), 'cruzada-')), CARP = join(T, 'casos'), herramienta = new URL('../control/cruzada.mjs', import.meta.url).pathname;
const CORRIDA = Date.now().toString(36).toUpperCase().slice(-6), R = [];
const correr = (cmd, o = {}, stdin = '') => { const x = spawnSync(process.execPath, [herramienta, cmd, ...Object.entries({ url, secrets: resolve(SEC), carpeta: CARP, prefijo: 'DEMO-', ...o }).flatMap(([k, v]) => [`--${k}`, v])], { input: stdin + '\n', encoding: 'utf8' }); return { ok: x.status === 0, txt: (x.stdout + x.stderr).trim() }; };
const caso = (prueba, go, re, r) => { const ok = r.ok === go && re.test(r.txt); R.push({ prueba, ok, detalle: r.txt.split('\n').at(-1).slice(0, 300) }); console.log(`${ok ? 'OK ' : 'FALLA'} | ${prueba} | ${r.txt.split('\n').at(-1).slice(0, 220)}`); };
const archivo = (n, x) => { const f = join(T, n); writeFileSync(f, typeof x === 'string' ? x : JSON.stringify(x)); return f; };
const caja = (id, f) => join(CARP, id, f), leer = (f) => JSON.parse(readFileSync(f, 'utf8'));
/** Responde como lo haría un auditor: copia los campos fijados en las instrucciones que recibió. */
function opinar(id, n, cambios = {}, cumple = true) { const t = readFileSync(caja(id, `${n}-para-andres.txt`), 'utf8'), i = t.indexOf('{'), o = JSON.parse(t.slice(i, t.indexOf('\nDATOS\n')));
  o.decision = 'GO'; o.motivo = 'Opinión sintética de prueba, recalculada desde los parámetros'; o.criterios.forEach((c) => { c.cumple = cumple; c.comprobacion = 'Recalculado desde los parámetros'; }); return archivo(`op-${id}-${n}.txt`, 'Mi respuesta:\n```json\n' + JSON.stringify({ ...o, ...cambios }) + '\n```'); }
const borrador = (x) => { const s = D.conControl(D.solicitudBase(`GRW-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${CORRIDA}${x}`)); return s; };
const nuevo = (x, circuito) => { const s = borrador(x); return [s.id_solicitud, correr('encargo', { archivo: archivo(`${x}.json`, s), circuito, 'chat-marco': `marco-${x}-chat`, 'chat-ejecutor': `ejecutor-${x}-chat`, 'chat-andres': `andres-${x}-chat` })]; };

caso('X1 Alta cancelada: no registra nada', false, /cancelado/, correr('alta', {}, 'no'));
caso('X2 Alta de Marco, ejecutor y Andrés en ambas plataformas, y Miguel', true, /Registradas 7 identidades/, correr('alta', {}, 'REGISTRO'));
caso('X3 Repetir el alta no duplica ni cambia claves', true, /Registradas 0 identidades/, correr('alta', {}, 'REGISTRO'));
for (const [x, circuito, aud] of [['G', 'gpt', 'DEMO-ANDRES-CLAUDE'], ['C', 'claude', 'DEMO-ANDRES-GPT']]) {
  const [id, r] = nuevo(x, circuito); caso(`${x}1 Encargo del circuito ${circuito}, lo audita la otra plataforma`, true, new RegExp(circuito === 'gpt' ? 'anthropic-claude' : 'openai-gpt'), r);
  caso(`${x}2 Opinión previa de Andrés de la misma plataforma`, false, /auditor no coincide/, correr('autorizar', { id, opinion: opinar(id, 1, { auditor: `DEMO-ANDRES-${circuito.toUpperCase()}` }) }, 'AUTORIZO'));
  caso(`${x}3 GO previo de ${aud}: ejecuta y retiene`, true, /retenido/, correr('autorizar', { id, opinion: opinar(id, 1) }, 'AUTORIZO'));
  const oculto = !leer(caja(id, 'respuesta-ejecucion.json')).resultado; R.push({ prueba: `${x}4 La ejecución no revela el resultado`, ok: oculto }); console.log(`${oculto ? 'OK ' : 'FALLA'} | ${x}4 La ejecución no revela el resultado`);
  caso(`${x}5 Lectura firmada por Miguel`, true, /2-para-andres/, correr('revisar', { id, 'chat-miguel': 'miguel-equipo-local' }));
  caso(`${x}6 Opinión final sobre otro resultado`, false, /resultado_hash no coincide/, correr('dictaminar', { id, opinion: opinar(id, 2, { resultado_hash: 'a'.repeat(64) }) }, 'ACEPTO'));
  caso(`${x}7 GO con un criterio incumplido`, false, /criterios sin cumplir/, correr('dictaminar', { id, opinion: opinar(id, 2, {}, false) }, 'ACEPTO'));
  caso(`${x}8 Sin la confirmación de Miguel no se entrega`, false, /cancelado/, correr('dictaminar', { id, opinion: opinar(id, 2) }, ''));
  caso(`${x}9 Opinión conforme y firma de Miguel`, true, /ENTREGADA/, correr('dictaminar', { id, opinion: opinar(id, 2) }, 'ACEPTO'));
}
{ const [id] = nuevo('N', 'claude'); caso('N1 NO-GO previo de Andrés: no se ejecuta', false, /no autoriza/, correr('autorizar', { id, opinion: opinar(id, 1, { decision: 'NO-GO' }) }, 'AUTORIZO')); }
{ const [id] = nuevo('R', 'gpt'); correr('autorizar', { id, opinion: opinar(id, 1) }, 'AUTORIZO'); correr('revisar', { id, 'chat-miguel': 'miguel-equipo-local' });
  caso('R1 NO-GO final de Andrés: Miguel no puede aceptar', false, /cancelado/, correr('dictaminar', { id, opinion: opinar(id, 2, { decision: 'NO-GO' }, false) }, 'ACEPTO'));
  caso('R2 Rechazo firmado: el resultado no se entrega', true, /RECHAZADA_REVISION/, correr('dictaminar', { id, opinion: opinar(id, 2, { decision: 'NO-GO' }, false) }, 'RECHAZO')); }
// Aunque alguien evite la herramienta, el gate rechaza que Andrés comparta plataforma con quien ordena y ejecuta
{ const s = borrador('Z'), pem = (i) => readFileSync(join(SEC, 'claves', `${i}.pem`), 'utf8'), c = s.control;
  Object.assign(c, { orquestador: { identidad: 'DEMO-MARCO-GPT', sesion: 'marco-z-chat' }, ejecutor: { identidad: 'DEMO-EJECUTOR-GPT', sesion: 'ejecutor-z-chat' }, contraparte: { identidad: 'DEMO-ANDRES-GPT', sesion: 'andres-z-chat' }, revisor: { identidad: 'DEMO-MIGUEL-REVISOR' } }); c.clasificacion.responsable = c.ficha.responsable = 'DEMO-EJECUTOR-GPT';
  const h = N.hashEncargo(s), f = { orquestador: N.firmar(pem('DEMO-MARCO-GPT'), 'PRE_EXEC', 'ORQUESTADOR', s.id_solicitud, h), ejecutor: N.firmar(pem('DEMO-EJECUTOR-GPT'), 'PRE_EXEC', 'EJECUTOR', s.id_solicitud, h) }; f.contraparte = N.firmar(pem('DEMO-ANDRES-GPT'), 'PRE_EXEC', 'CONTRAPARTE', s.id_solicitud, N.hashContraparte(h, f)); c.firmas = f;
  const r = await (await fetch(`${url}/webhook/growthia-orq-pruebas`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-GrowthIA-Token': readFileSync(join(SEC, 'webhook_pruebas.token'), 'utf8').trim() }, body: JSON.stringify({ solicitud: s }) })).json();
  caso('Z1 GPT ordena, ejecuta y se audita a sí mismo, saltando la herramienta', false, /mismo controlador real/, { ok: r.estado !== 'RECHAZADA', txt: (r.errores || []).join('; ') }); }
writeFileSync(OUT, JSON.stringify(R, null, 1)); const n = R.filter((x) => x.ok).length; console.log(`${n}/${R.length} como se esperaba`); process.exit(n === R.length ? 0 : 1);
