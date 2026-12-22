// Conciliación de atenciones y cobros de JazOne: funciones puras. gen2.py las incrusta en el gate (validar) y en la operación (conciliar).
// Solo lee e informa: nunca corrige datos. Trabaja con ids internos; los nombres y teléfonos no se admiten.
//@@inicio
export const ID_ATENCION = /^ATE-[0-9a-f-]{8,36}$/, ID_COBRO = /^COB-[0-9a-f-]{8,36}$/;
const esObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const solo = (o, campos) => esObjeto(o) && Object.keys(o).length === campos.length && campos.every((k) => k in o);
export const esFecha = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + 'T00:00:00Z')) && new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) === v;
const monto = (v) => v === null || (Number.isInteger(v) && Math.abs(v) <= 1e9);
export function validarConciliacion(p, err) {
  if (!solo(p, ['moneda', 'desde', 'hasta', 'corte', 'atenciones', 'cobros'])) { err.push('parametros debe tener exactamente moneda, desde, hasta, corte, atenciones y cobros'); return; }
  if (p.moneda !== 'CLP') err.push("parametros.moneda debe ser 'CLP'");
  if (![p.desde, p.hasta, p.corte].every(esFecha) || p.desde > p.hasta) err.push('parametros: desde, hasta y corte deben ser fechas AAAA-MM-DD, con desde <= hasta');
  if (!Array.isArray(p.atenciones) || p.atenciones.length < 1 || p.atenciones.length > 300) { err.push('parametros.atenciones debe tener 1 a 300 elementos'); return; }
  if (!Array.isArray(p.cobros) || p.cobros.length > 600) { err.push('parametros.cobros debe tener 0 a 600 elementos'); return; }
  p.atenciones.forEach((x, i) => {
    if (!solo(x, ['id', 'fecha', 'venta_neta', 'costo'])) err.push(`atenciones[${i}] con campos faltantes o no permitidos`);
    else if (typeof x.id !== 'string' || !ID_ATENCION.test(x.id) || !esFecha(x.fecha) || !monto(x.venta_neta) || !monto(x.costo)) err.push(`atenciones[${i}] con valores inválidos`);
    else if (x.fecha < p.desde || x.fecha > p.hasta) err.push(`atenciones[${i}] fuera del periodo`);
  });
  p.cobros.forEach((x, i) => {
    if (!solo(x, ['id', 'atencion_id', 'fecha', 'importe', 'con_comprobante'])) err.push(`cobros[${i}] con campos faltantes o no permitidos`);
    else if (typeof x.id !== 'string' || !ID_COBRO.test(x.id) || !(x.atencion_id === null || (typeof x.atencion_id === 'string' && ID_ATENCION.test(x.atencion_id))) || !esFecha(x.fecha) || !monto(x.importe) || typeof x.con_comprobante !== 'boolean') err.push(`cobros[${i}] con valores inválidos`);
  });
}
export function conciliar(p) {
  const suma = (l, k) => l.reduce((s, x) => s + (x[k] || 0), 0), veces = (l) => l.reduce((m, x) => m.set(x.id, (m.get(x.id) || 0) + 1), new Map());
  const alertas = [], alerta = (tipo, id, detalle) => alertas.push({ tipo, id, detalle });
  for (const [l, n] of [[p.atenciones, 'atención'], [p.cobros, 'cobro']]) for (const [id, c] of veces(l)) if (c > 1) alerta('ID_REPETIDO', id, `${n} registrada ${c} veces`);
  const detalle = p.atenciones.map((a) => {
    const c = p.cobros.filter((x) => x.atencion_id === a.id), cobrado = suma(c, 'importe');
    const estado = a.venta_neta === null ? 'SIN_VENTA' : !c.length ? 'SIN_COBRO' : cobrado === a.venta_neta ? 'CONCILIADA' : 'DIFERENCIA';
    if (a.fecha > p.corte) alerta('FECHA_FUTURA', a.id, `atención del ${a.fecha}, posterior al corte ${p.corte}`);
    if (a.costo === null) alerta('SIN_COSTO', a.id, 'la atención no tiene costo registrado');
    return { id: a.id, fecha: a.fecha, venta_neta: a.venta_neta, cobrado, diferencia: a.venta_neta === null ? null : cobrado - a.venta_neta, cobros: c.length, estado };
  }).sort((x, y) => (x.fecha + x.id < y.fecha + y.id ? -1 : 1));
  const ids = new Set(p.atenciones.map((a) => a.id)), huerfanos = p.cobros.filter((c) => !ids.has(c.atencion_id));
  for (const c of p.cobros) {
    if (c.importe === null) alerta('SIN_IMPORTE', c.id, 'el cobro no tiene importe');
    else if (c.importe !== 0 && Math.abs(c.importe) < 1000) alerta('POSIBLE_ERROR_DE_UNIDAD', c.id, `importe ${c.importe} CLP: puede estar escrito en miles`);
    if (c.fecha > p.corte) alerta('FECHA_FUTURA', c.id, `cobro del ${c.fecha}, posterior al corte ${p.corte}`);
    if (!c.con_comprobante) alerta('SIN_COMPROBANTE', c.id, 'el cobro no tiene comprobante registrado');
    if (!ids.has(c.atencion_id)) alerta('COBRO_SIN_ATENCION', c.id, 'el cobro no corresponde a ninguna atención del periodo');
  }
  alertas.sort((x, y) => (x.tipo + x.id < y.tipo + y.id ? -1 : 1));
  const n = (e) => detalle.filter((x) => x.estado === e).length, venta = suma(p.atenciones, 'venta_neta'), cobrado = suma(p.cobros, 'importe');
  return { moneda: p.moneda, periodo: { desde: p.desde, hasta: p.hasta, corte: p.corte },
    totales: { atenciones: p.atenciones.length, cobros: p.cobros.length, venta_neta: venta, cobrado, cobrado_sin_atencion: suma(huerfanos, 'importe'), diferencia: cobrado - venta },
    por_estado: { CONCILIADA: n('CONCILIADA'), DIFERENCIA: n('DIFERENCIA'), SIN_COBRO: n('SIN_COBRO'), SIN_VENTA: n('SIN_VENTA') },
    detalle, alertas, nota: 'Informe de solo lectura. No corrige datos: cada diferencia requiere comprobante y decisión humana.', motor: 'n8n Code node (sin IA)' };
}
//@@fin
