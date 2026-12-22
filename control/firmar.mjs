#!/usr/bin/env node
// Herramienta de firma de cada parte. Cada quien la ejecuta en SU equipo con SU clave: la privada nunca se comparte.
//   node firmar.mjs generar  --identidad ANDRES --clave andres.pem
//   node firmar.mjs encargo  --archivo solicitud.json --rol ORQUESTADOR|EJECUTOR|CONTRAPARTE --clave k.pem   (la contraparte firma al final)
//   node firmar.mjs lectura  --id GRW-... --identidad ANDRES --sesion <sesión> --clave andres.pem
//   node firmar.mjs dictamen --archivo dictamen.json --clave andres.pem
import { generateKeyPairSync } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { PROTOCOLO, hashEncargo, hashContraparte, hashMensaje, firmar, huellaClave } from './nucleo.mjs';
const [cmd, ...r] = process.argv.slice(2), a = {};
for (let i = 0; i < r.length; i += 2) a[r[i].replace(/^--/, '')] = r[i + 1];
const falta = (...k) => { for (const x of k) if (!a[x]) { console.error(`falta --${x}`); process.exit(2); } };
const leer = (f) => JSON.parse(readFileSync(f, 'utf8'));
if (cmd === 'generar') {
  falta('identidad', 'clave');
  if (existsSync(a.clave)) { console.error('el archivo de clave ya existe; no se sobrescribe'); process.exit(2); }
  const k = generateKeyPairSync('ed25519'), pub = k.publicKey.export({ type: 'spki', format: 'pem' });
  writeFileSync(a.clave, k.privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600, flag: 'wx' });
  console.log(JSON.stringify({ identidad: a.identidad, clave_publica: pub, huella: huellaClave(pub) }, null, 2));
} else if (cmd === 'encargo') {
  falta('archivo', 'rol', 'clave');
  const s = leer(a.archivo), h = hashEncargo(s), f = (s.control.firmas ||= {});
  if (!['ORQUESTADOR', 'EJECUTOR', 'CONTRAPARTE'].includes(a.rol)) { console.error('rol inválido'); process.exit(2); }
  if (a.rol === 'CONTRAPARTE' && !(f.orquestador && f.ejecutor)) { console.error('la contraparte firma después de orquestador y ejecutor'); process.exit(2); }
  f[a.rol.toLowerCase()] = firmar(readFileSync(a.clave, 'utf8'), 'PRE_EXEC', a.rol, s.id_solicitud, a.rol === 'CONTRAPARTE' ? hashContraparte(h, f) : h);
  writeFileSync(a.archivo, JSON.stringify(s, null, 1)); console.log(`firmado como ${a.rol}: encargo ${h}`);
} else if (cmd === 'lectura') {
  falta('id', 'identidad', 'sesion', 'clave');
  const m = { protocolo: PROTOCOLO, tipo: 'LECTURA_REVISION', id_solicitud: a.id, revisor: { identidad: a.identidad, sesion: a.sesion }, emitido: new Date().toISOString() };
  m.firma = firmar(readFileSync(a.clave, 'utf8'), 'LECTURA', 'REVISOR', m.id_solicitud, hashMensaje(m)); console.log(JSON.stringify(m));
} else if (cmd === 'dictamen') {
  falta('archivo', 'clave');
  const m = leer(a.archivo); m.emitido = new Date().toISOString();
  m.firma = firmar(readFileSync(a.clave, 'utf8'), 'DICTAMEN', 'REVISOR', m.id_solicitud, hashMensaje(m)); console.log(JSON.stringify(m));
} else { console.error('comandos: generar | encargo | lectura | dictamen'); process.exit(2); }
