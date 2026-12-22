// CSV SINTÉTICOS con la misma estructura que las hojas de JazOne. Ningún dato es real. Incluyen los defectos vistos en noviembre.
const u = (p, n) => `${p}-0000000${n}-0000-4000-8000-000000000000`;
export const A = (n) => u('ATE', n), C = (n) => u('COB', n);
export const ATENCIONES = ['atencion_id,fecha,nombre,telefono,observaciones,valor_cobrado,venta_neta,costo_real',
  `${A(1)},2026-12-01,"Persona, Ficticia",+56900000001,"dice ""hola""\ny otra línea",28000,28000,5000`, `${A(2)},02/12/2026,Ficticia Dos,+56900000002,,28,$28.000,`,
  `${A(3)},2026-12-03,Ficticia Tres,+56900000003,,30000,30000,4000`, `${A(4)},2026-12-20,Ficticia Cuatro,+56900000004,,20000,20000,3000`, `${A(5)},2026-11-15,Fuera de periodo,+56900000005,,9000,9000,1000`].join('\r\n');
export const COBROS = ['cobro_id,reserva_id,atencion_id,cliente_id,fecha,importe,tipo,medio,comprobante,created_at',
  `${C(1)},R1,${A(1)},CLI-1,2026-12-01,20000,Abono,Transferencia,C-1,`, `${C(2)},R1,${A(1)},CLI-1,2026-12-01,8000,Saldo,Transferencia,C-2,`, `${C(3)},R2,${A(2)},CLI-2,2026-12-02,28,Saldo,Transferencia,C-3,`,
  `${C(4)},R4,${A(4)},CLI-4,2026-12-20,20000,Saldo,Efectivo,,`, `${C(5)},R5,${A(5)},CLI-5,2026-12-05,9000,Saldo,Efectivo,C-5,`, `${C(6)},R9,,CLI-9,2026-12-06,5000,Saldo,Efectivo,C-6,`].join('\n') + '\n';
export const PERIODO = { desde: '2026-12-01', hasta: '2026-12-31', corte: '2026-12-10' };
