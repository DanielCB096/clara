import assert from 'node:assert/strict';
import test from 'node:test';

import {
  crearDatosVacios,
  crearFondo,
  crearMovimientoFondo,
  crearAbonoFondo,
  crearRetiroFondo,
  CATEGORIA_RETIRO_FONDO_ID,
  calcularFondos,
  crearPlan,
  resumenPlan,
  migrar,
  fusionarDocumentos,
  fusionarDocumentos3,
  fusionarDatos,
  documentosIguales,
  esCopiaConflicto,
  validarDatosGuardados,
  validarRespaldo,
  empaquetarRespaldo,
  verificarIntegridadRespaldo,
  VERSION_ESQUEMA,
} from '../core.js';

const AHORA = new Date('2027-01-15T12:00:00Z');
const HOY = '2027-01-15';
const clon = (x) => JSON.parse(JSON.stringify(x));

function datosConFondos() {
  const datos = crearDatosVacios();
  datos.fondos = [
    crearFondo({
      nombre: 'Fondo Japón',
      categoriaId: 'cat-egr-ahorro-japon',
      saldoInicial: 800000,
      objetivo: 12300000,
      fechaObjetivo: '2028-05-15',
    }, { id: 'fondo-japon', ahora: AHORA }),
    crearFondo({
      nombre: 'Emergencia',
      categoriaId: 'cat-egr-imprevistos',
      saldoInicial: 100000,
      objetivo: 500000,
    }, { id: 'fondo-emergencia', ahora: AHORA }),
  ];
  return datos;
}

function mov(id, fondoId, tipo, monto, fecha, extra = {}) {
  return {
    id, fondoId, tipo, monto, fecha,
    persona: 'comun',
    nota: '',
    creadoEn: `${fecha}T10:00:00.000Z`,
    actualizadoEn: `${fecha}T10:00:00.000Z`,
    ...extra,
  };
}

// ---------------------------------------------------------------------------
// Creación y validación de movimientos directos de fondo
// ---------------------------------------------------------------------------

test('crearMovimientoFondo: campos, valores por defecto y validaciones', () => {
  const abono = crearMovimientoFondo(
    { fondoId: 'fondo-japon', tipo: 'abono', monto: 150000, fecha: '2027-01-10', persona: 'ella', nota: '  Quincena 1  ' },
    { id: 'm1', ahora: AHORA, hoy: HOY }
  );
  assert.equal(abono.id, 'm1');
  assert.equal(abono.fondoId, 'fondo-japon');
  assert.equal(abono.tipo, 'abono');
  assert.equal(abono.monto, 150000);
  assert.equal(abono.fecha, '2027-01-10');
  assert.equal(abono.persona, 'ella');
  assert.equal(abono.nota, 'Quincena 1');
  assert.equal(abono.creadoEn, AHORA.toISOString());
  assert.equal(abono.actualizadoEn, AHORA.toISOString());

  const retiro = crearMovimientoFondo(
    { fondoId: 'fondo-japon', tipo: 'retiro', monto: 500, fecha: HOY },
    { ahora: AHORA, hoy: HOY }
  );
  assert.equal(retiro.tipo, 'retiro');
  assert.equal(retiro.persona, 'comun');
  assert.equal(retiro.nota, '');
  assert.ok(retiro.id);

  assert.throws(() => crearMovimientoFondo({ fondoId: 'f', tipo: 'otro', monto: 100, fecha: HOY }, { ahora: AHORA, hoy: HOY }), /tipo/i);
  assert.throws(() => crearMovimientoFondo({ fondoId: '', tipo: 'abono', monto: 100, fecha: HOY }, { ahora: AHORA, hoy: HOY }), /fondo/i);
  assert.throws(() => crearMovimientoFondo({ fondoId: 'f', tipo: 'abono', monto: 0, fecha: HOY }, { ahora: AHORA, hoy: HOY }), /monto/i);
  assert.throws(() => crearMovimientoFondo({ fondoId: 'f', tipo: 'abono', monto: 10.5, fecha: HOY }, { ahora: AHORA, hoy: HOY }), /monto/i);
  assert.throws(() => crearMovimientoFondo({ fondoId: 'f', tipo: 'abono', monto: 999999999999, fecha: HOY }, { ahora: AHORA, hoy: HOY }), /máximo/i);
  assert.throws(() => crearMovimientoFondo({ fondoId: 'f', tipo: 'abono', monto: 100 }, { ahora: AHORA, hoy: HOY }), /fecha/i);
  assert.throws(() => crearMovimientoFondo({ fondoId: 'f', tipo: 'abono', monto: 100, fecha: 'enero' }, { ahora: AHORA, hoy: HOY }), /fecha/i);
  assert.throws(() => crearMovimientoFondo({ fondoId: 'f', tipo: 'abono', monto: 100, fecha: '2027-01-16' }, { ahora: AHORA, hoy: HOY }), /futuro/i);
  assert.throws(() => crearMovimientoFondo({ fondoId: 'f', tipo: 'abono', monto: 100, fecha: HOY, persona: 'otro' }, { ahora: AHORA, hoy: HOY }), /persona/i);
});

// ---------------------------------------------------------------------------
// Abonos y retiros con su egreso / ingreso vinculado (se ven en Inicio)
// ---------------------------------------------------------------------------

test('crearAbonoFondo: crea el movimiento y su egreso vinculado en la categoría del fondo', () => {
  const datos = datosConFondos();
  const { movimiento, egreso } = crearAbonoFondo(datos, {
    fondoId: 'fondo-japon', monto: 50000, fecha: '2027-01-10', persona: 'ella', nota: 'Quincena 1',
  }, { ahora: AHORA, hoy: HOY });

  assert.equal(movimiento.tipo, 'abono');
  assert.equal(movimiento.fondoId, 'fondo-japon');
  assert.equal(movimiento.monto, 50000);
  assert.equal(movimiento.persona, 'ella');
  assert.equal(movimiento.nota, 'Quincena 1');
  assert.equal(movimiento.egresoId, egreso.id);

  assert.ok(egreso.id);
  assert.equal(egreso.monto, 50000);
  assert.equal(egreso.fecha, '2027-01-10');
  assert.equal(egreso.categoriaId, 'cat-egr-ahorro-japon');
  assert.equal(egreso.persona, 'ella');
  assert.equal(egreso.nota, 'Quincena 1');
  assert.equal(egreso.fondoMovimientoId, movimiento.id);

  // Es una función pura sobre las listas: no modifica `datos`.
  assert.equal(datos.fondoMovimientos.length, 0);
  assert.equal(datos.egresos.length, 0);

  assert.throws(() => crearAbonoFondo(datos, { fondoId: 'no-existe', monto: 100, fecha: HOY }, { ahora: AHORA, hoy: HOY }), /fondo no existe/i);
  assert.throws(() => crearAbonoFondo(datos, { fondoId: 'fondo-japon', monto: 0, fecha: HOY }, { ahora: AHORA, hoy: HOY }), /monto/i);
  assert.throws(() => crearAbonoFondo(datos, { fondoId: 'fondo-japon', monto: 100, fecha: '2027-01-16' }, { ahora: AHORA, hoy: HOY }), /futuro/i);
});

test('calcularFondos: el egreso vinculado de un abono no se cuenta dos veces', () => {
  const datos = datosConFondos();
  const { movimiento, egreso } = crearAbonoFondo(datos, {
    fondoId: 'fondo-japon', monto: 50000, fecha: '2027-01-10', persona: 'comun', nota: '',
  }, { ahora: AHORA, hoy: HOY });
  datos.fondoMovimientos.push(movimiento);
  datos.egresos.push(egreso);
  // Un egreso manual adicional en la misma categoría sí suma como aporte.
  datos.egresos.push({ id: 'manual', monto: 20000, fecha: '2027-01-11', categoriaId: 'cat-egr-ahorro-japon', persona: 'comun', nota: '' });

  const [japon] = calcularFondos(datos, '2027-01-15');
  assert.equal(japon.abonos, 50000);
  assert.equal(japon.aportado, 20000); // solo el egreso manual
  assert.equal(japon.actual, 800000 + 20000 + 50000); // 870,000 (el abono cuenta una vez)
  assert.equal(japon.faltante, 12300000 - 870000);
});

test('crearRetiroFondo: crea el movimiento y su ingreso vinculado en «Retiro de fondos» y valida el saldo', () => {
  const datos = datosConFondos();
  const { movimiento, ingreso } = crearRetiroFondo(datos, {
    fondoId: 'fondo-japon', monto: 20000, fecha: '2027-01-10', persona: 'el', nota: 'Para gasto',
  }, { ahora: AHORA, hoy: HOY });

  assert.equal(movimiento.tipo, 'retiro');
  assert.equal(movimiento.ingresoId, ingreso.id);
  assert.equal(ingreso.categoriaId, CATEGORIA_RETIRO_FONDO_ID);
  assert.equal(ingreso.monto, 20000);
  assert.equal(ingreso.persona, 'el');
  assert.equal(ingreso.nota, 'Para gasto');
  assert.equal(ingreso.fondoMovimientoId, movimiento.id);
  assert.ok(datos.categoriasIngresos.some((c) => c.id === CATEGORIA_RETIRO_FONDO_ID && c.nombre === 'Retiro de fondos'));

  // No duplica la categoría si ya existe.
  const antes = datos.categoriasIngresos.length;
  crearRetiroFondo(datos, { fondoId: 'fondo-japon', monto: 10000, fecha: '2027-01-11' }, { ahora: AHORA, hoy: HOY });
  assert.equal(datos.categoriasIngresos.length, antes);

  // No se puede retirar más que el saldo actual (8,000).
  assert.throws(() => crearRetiroFondo(datos, { fondoId: 'fondo-japon', monto: 800001, fecha: HOY }, { ahora: AHORA, hoy: HOY }), /saldo actual/i);
  assert.throws(() => crearRetiroFondo(datos, { fondoId: 'x', monto: 100, fecha: HOY }, { ahora: AHORA, hoy: HOY }), /fondo no existe/i);

  // Al registrar el retiro, el saldo baja.
  const r2 = crearRetiroFondo(datos, { fondoId: 'fondo-japon', monto: 20000, fecha: '2027-01-10' }, { ahora: AHORA, hoy: HOY });
  datos.fondoMovimientos.push(r2.movimiento);
  datos.ingresos.push(r2.ingreso);
  const [japon] = calcularFondos(datos, HOY);
  assert.equal(japon.retiros, 20000);
  assert.equal(japon.actual, 780000);
});

test('resumenPlan y totales del mes: abono con egreso vinculado y retiro con ingreso vinculado cuentan una sola vez', () => {
  const datos = datosConFondos();
  datos.plan = crearPlan({
    nombre: 'Plan 2027',
    fondoId: 'fondo-japon',
    metas: [{ desde: '2027-01-01', monto: 400000 }],
  }, { id: 'plan-2027', ahora: AHORA });

  // Egreso manual en la categoría del fondo.
  datos.egresos.push({ id: 'manual', monto: 100000, fecha: '2027-01-05', categoriaId: 'cat-egr-ahorro-japon', persona: 'comun', nota: '' });
  // Abono con su egreso vinculado.
  const abono = crearAbonoFondo(datos, { fondoId: 'fondo-japon', monto: 200000, fecha: '2027-01-10', persona: 'comun', nota: '' }, { ahora: AHORA, hoy: HOY });
  datos.fondoMovimientos.push(abono.movimiento);
  datos.egresos.push(abono.egreso);
  // Retiro con su ingreso vinculado.
  const retiro = crearRetiroFondo(datos, { fondoId: 'fondo-japon', monto: 50000, fecha: '2027-01-11', persona: 'comun', nota: '' }, { ahora: AHORA, hoy: HOY });
  datos.fondoMovimientos.push(retiro.movimiento);
  datos.ingresos.push(retiro.ingreso);

  const resumen = resumenPlan(datos, '2027-01', '2027-01-31');
  assert.equal(resumen.ahorroMes, 250000); // 100,000 manual + 200,000 abono − 50,000 retiro
  assert.deepEqual(resumen.ahorroMesDetalle, { egresos: 100000, abonos: 200000, retiros: 50000 });
  assert.equal(resumen.porcentajeAhorro, 63); // 250,000 / 400,000 = 62.5 → 63
  assert.equal(resumen.fondo.actual, 1050000); // 800,000 + 100,000 + 200,000 − 50,000
  assert.equal(resumen.fondo.aportado, 100000); // solo el egreso manual
  assert.equal(resumen.fondo.abonos, 200000);
  assert.equal(resumen.fondo.retiros, 50000);

  // En los totales del mes (Inicio), el abono sí aparece como egreso y el retiro como ingreso, cada uno una vez.
  const egresosMes = datos.egresos.filter((e) => e.fecha.slice(0, 7) === '2027-01').reduce((s, e) => s + e.monto, 0);
  const ingresosMes = datos.ingresos.filter((i) => i.fecha.slice(0, 7) === '2027-01').reduce((s, i) => s + i.monto, 0);
  assert.equal(egresosMes, 300000); // manual 100,000 + egreso vinculado del abono 200,000
  assert.equal(ingresosMes, 50000); // ingreso vinculado del retiro
});

// ---------------------------------------------------------------------------
// Migración v3 → v5 (actual)
// ---------------------------------------------------------------------------

test('migrar v3 → v5: agrega fondoMovimientos y cotizacionesVuelo sin perder datos y normaliza movimientos', () => {
  const v3 = {
    version: 3,
    configuracion: { moneda: 'MXN', tema: 'auto', locale: 'es-MX' },
    categoriasIngresos: [{ id: 'cat-ing-otros', nombre: 'Otros' }],
    categoriasEgresos: [{ id: 'cat-egr-otros', nombre: 'Otros' }],
    presupuestos: { 'cat-egr-otros': 100000 },
    ingresos: [],
    egresos: [],
    pendientes: [],
    reglasRecurrentes: [],
    fondos: [crearFondo({ nombre: 'Fondo Japón', categoriaId: 'cat-egr-ahorro-japon', saldoInicial: 800000, objetivo: 12300000 }, { id: 'fondo-japon', ahora: AHORA })],
    plan: crearPlan({ nombre: 'Plan 2027', fondoId: 'fondo-japon', metas: [{ desde: '2027-01-01', monto: 400000 }] }, { id: 'plan-2027', ahora: AHORA }),
    medidas: [],
    viaje: [],
    eliminados: [],
  };

  const m = migrar(v3);
  assert.equal(m.version, VERSION_ESQUEMA);
  assert.equal(m.version, 5);
  assert.deepEqual(m.fondoMovimientos, []);
  assert.equal(m.fondos.length, 1);
  assert.equal(m.plan.id, 'plan-2027');
  assert.equal(m.presupuestos['cat-egr-otros'], 100000);

  const conMov = {
    ...m,
    fondoMovimientos: [
      { id: 'm1', fondoId: 'fondo-japon', tipo: 'retiro', monto: 100, fecha: '2027-01-02', persona: 'otro', nota: '' },
    ],
  };
  const m2 = migrar(conMov);
  assert.equal(m2.version, 5);
  assert.equal(m2.fondoMovimientos.length, 1);
  assert.equal(m2.fondoMovimientos[0].persona, 'comun');
  assert.equal(m2.fondoMovimientos[0].tipo, 'retiro');
  // Idempotente
  const m3 = migrar(m2);
  assert.equal(m3.version, 5);
  assert.equal(documentosIguales(m2.fondoMovimientos, m3.fondoMovimientos), true);
});

// ---------------------------------------------------------------------------
// Cálculo de saldo de fondos: inicial + egresos vinculados + abonos − retiros
// ---------------------------------------------------------------------------

test('calcularFondos: suma egresos de su categoría, abonos directos y resta retiros', () => {
  const datos = datosConFondos();
  datos.egresos = [
    { id: 'e1', monto: 400000, fecha: '2027-01-05', categoriaId: 'cat-egr-ahorro-japon', persona: 'comun' },
    { id: 'e2', monto: 600000, fecha: '2027-02-05', categoriaId: 'cat-egr-ahorro-japon', persona: 'comun' },
    { id: 'e3', monto: 999999, fecha: '2027-02-06', categoriaId: 'cat-egr-otros', persona: 'comun' },
  ];
  datos.fondoMovimientos = [
    mov('m1', 'fondo-japon', 'abono', 250000, '2027-02-10'),
    mov('m2', 'fondo-japon', 'abono', 100000, '2027-02-11'),
    mov('m3', 'fondo-japon', 'retiro', 50000, '2027-02-12'),
    mov('m4', 'fondo-emergencia', 'abono', 75000, '2027-02-12'),
  ];

  const [japon, emergencia] = calcularFondos(datos, '2028-01-15');
  assert.equal(japon.aportado, 1000000);
  assert.equal(japon.abonos, 350000);
  assert.equal(japon.retiros, 50000);
  assert.equal(japon.movimientos, 3);
  assert.equal(japon.actual, 2100000); // 800,000 + 1,000,000 + 350,000 − 50,000
  assert.equal(japon.faltante, 10200000);
  assert.equal(japon.porcentaje, 17);
  assert.equal(japon.completo, false);

  assert.equal(emergencia.aportado, 0);
  assert.equal(emergencia.abonos, 75000);
  assert.equal(emergencia.retiros, 0);
  assert.equal(emergencia.movimientos, 1);
  assert.equal(emergencia.actual, 175000); // 100,000 + 75,000
  assert.equal(emergencia.porcentaje, 35);
});

test('calcularFondos: retiros que dejan saldo negativo no rompen el porcentaje', () => {
  const datos = crearDatosVacios();
  datos.fondos = [crearFondo({ nombre: 'Meta', categoriaId: 'cat-egr-otros', saldoInicial: 10000, objetivo: 100000 }, { id: 'f1', ahora: AHORA })];
  datos.fondoMovimientos = [mov('r1', 'f1', 'retiro', 15000, '2027-01-10')];
  const [f] = calcularFondos(datos, '2027-01-15');
  assert.equal(f.actual, -5000);
  assert.equal(f.porcentaje, 0);
  assert.equal(f.faltante, 105000);
  assert.equal(f.completo, false);
  assert.equal(f.retiros, 15000);
});

// ---------------------------------------------------------------------------
// Plan 2027: el ahorro del mes cuenta egresos vinculados + abonos − retiros
// ---------------------------------------------------------------------------

test('resumenPlan: suma abonos directos del fondo del plan, resta retiros y no duplica egresos', () => {
  const datos = datosConFondos();
  datos.plan = crearPlan({
    nombre: 'Plan 2027',
    fondoId: 'fondo-japon',
    metas: [
      { desde: '2027-01-01', monto: 400000 },
      { desde: '2027-04-01', monto: 700000 },
    ],
  }, { id: 'plan-2027', ahora: AHORA });
  datos.egresos = [
    { id: 'e1', monto: 100000, fecha: '2027-01-05', categoriaId: 'cat-egr-ahorro-japon', persona: 'comun' },
    { id: 'e2', monto: 50000, fecha: '2027-02-01', categoriaId: 'cat-egr-ahorro-japon', persona: 'comun' },
    { id: 'e3', monto: 999999, fecha: '2027-01-06', categoriaId: 'cat-egr-otros', persona: 'comun' },
  ];
  datos.fondoMovimientos = [
    mov('m1', 'fondo-japon', 'abono', 200000, '2027-01-10'),
    mov('m2', 'fondo-japon', 'abono', 300000, '2027-02-05'),
    mov('m3', 'fondo-japon', 'retiro', 50000, '2027-02-06'),
    mov('m4', 'fondo-emergencia', 'abono', 999999, '2027-01-10'), // otro fondo: no cuenta
  ];

  const enero = resumenPlan(datos, '2027-01', '2027-01-31');
  assert.equal(enero.metaAhorro, 400000);
  assert.equal(enero.ahorroMes, 300000); // 1,000 egreso + 2,000 abono
  assert.deepEqual(enero.ahorroMesDetalle, { egresos: 100000, abonos: 200000, retiros: 0 });
  assert.equal(enero.porcentajeAhorro, 75);
  assert.equal(enero.completoMes, false);
  // Saldo del fondo: 8,000 + 1,500 (egresos) + 5,000 (abonos) − 500 (retiro)
  assert.equal(enero.fondo.actual, 1400000);

  const febrero = resumenPlan(datos, '2027-02', '2027-02-28');
  assert.equal(febrero.metaAhorro, 400000); // abril aún no empieza
  assert.equal(febrero.ahorroMes, 300000); // 500 egreso + 3,000 abono − 500 retiro
  assert.deepEqual(febrero.ahorroMesDetalle, { egresos: 50000, abonos: 300000, retiros: 50000 });
  assert.equal(febrero.porcentajeAhorro, 75);

  // Un retiro sin aportes deja el ahorro del mes en negativo; el porcentaje no baja de 0.
  const marzo = new Date('2027-03-31T12:00:00Z');
  datos.fondoMovimientos.push(crearMovimientoFondo(
    { fondoId: 'fondo-japon', tipo: 'retiro', monto: 100000, fecha: '2027-03-10' },
    { id: 'm5', ahora: marzo, hoy: '2027-03-31' }
  ));
  const resumenMarzo = resumenPlan(datos, '2027-03', '2027-03-31');
  assert.equal(resumenMarzo.ahorroMes, -100000);
  assert.deepEqual(resumenMarzo.ahorroMesDetalle, { egresos: 0, abonos: 0, retiros: 100000 });
  assert.equal(resumenMarzo.porcentajeAhorro, 0);
  assert.equal(resumenMarzo.completoMes, false);

  // Abril: la meta sube a $7,000 y un abono directo de $7,000 la cumple completa.
  datos.fondoMovimientos.push(crearMovimientoFondo(
    { fondoId: 'fondo-japon', tipo: 'abono', monto: 700000, fecha: '2027-04-05' },
    { id: 'm6', ahora: new Date('2027-04-30T12:00:00Z'), hoy: '2027-04-30' }
  ));
  const abril = resumenPlan(datos, '2027-04', '2027-04-30');
  assert.equal(abril.metaAhorro, 700000);
  assert.equal(abril.ahorroMes, 700000);
  assert.equal(abril.porcentajeAhorro, 100);
  assert.equal(abril.completoMes, true);
});

// ---------------------------------------------------------------------------
// Sincronización: unión por id, tombstones y conflictos también para movimientos
// ---------------------------------------------------------------------------

test('fusionarDocumentos: une movimientos de fondo por id, gana el más reciente y respeta tombstones', () => {
  const base = datosConFondos();
  const local = clon(base);
  local.fondoMovimientos = [mov('m1', 'fondo-japon', 'abono', 100000, '2027-01-10')];
  local.eliminados = [{ tipo: 'fondoMovimiento', id: 'm2', eliminadoEn: '2027-01-11T00:00:00.000Z' }];

  const remoto = clon(base);
  remoto.fondoMovimientos = [
    mov('m1', 'fondo-japon', 'abono', 120000, '2027-01-10', { actualizadoEn: '2027-01-10T11:00:00.000Z' }),
    mov('m2', 'fondo-japon', 'abono', 50000, '2027-01-09'), // anterior al tombstone: no revive
    mov('m3', 'fondo-japon', 'retiro', 30000, '2027-01-12'),
  ];

  const m = fusionarDocumentos(local, remoto);
  assert.deepEqual(m.fondoMovimientos.map((x) => x.id), ['m1', 'm3']);
  assert.equal(m.fondoMovimientos.find((x) => x.id === 'm1').monto, 120000);
  assert.equal(m.fondoMovimientos.find((x) => x.id === 'm3').tipo, 'retiro');
  // Simétrico salvo por el desempate de relojes empatados; aquí los sellos son distintos.
  assert.equal(m.fondoMovimientos.length, 2);
});

test('fusionarDocumentos3: conflicto en el mismo movimiento conserva ambas versiones y converge', () => {
  const base = datosConFondos();
  base.fondoMovimientos = [mov('m1', 'fondo-japon', 'abono', 100000, '2027-01-10')];

  const local = clon(base);
  local.fondoMovimientos[0].monto = 110000;
  local.fondoMovimientos[0].actualizadoEn = '2027-01-11T10:00:00.000Z';
  local.fondoMovimientos.push(mov('m2', 'fondo-japon', 'abono', 20000, '2027-01-11'));

  const remoto = clon(base);
  remoto.fondoMovimientos[0].monto = 130000;
  remoto.fondoMovimientos[0].actualizadoEn = '2027-01-11T10:05:00.000Z';
  remoto.fondoMovimientos.push(mov('m3', 'fondo-emergencia', 'abono', 30000, '2027-01-11'));

  const mA = fusionarDocumentos3(local, remoto, base);
  const mB = fusionarDocumentos3(remoto, local, base);
  assert.equal(documentosIguales(mA, mB), true);
  assert.equal(mA.fondoMovimientos.length, 4);

  const original = mA.fondoMovimientos.find((x) => x.id === 'm1');
  const copia = mA.fondoMovimientos.find((x) => String(x.id).startsWith('m1-conflicto-'));
  assert.equal(original.monto, 130000); // gana el sello más reciente
  assert.ok(copia);
  assert.equal(copia.conflicto, true);
  assert.equal(copia.conflictoDe, 'm1');
  assert.equal(copia.monto, 110000);
  assert.ok(mA.fondoMovimientos.some((x) => x.id === 'm2'));
  assert.ok(mA.fondoMovimientos.some((x) => x.id === 'm3'));

  // La copia en conflicto NO suma al saldo ni al ahorro del mes (no contar dos veces).
  assert.equal(esCopiaConflicto(original), false);
  assert.equal(esCopiaConflicto(copia), true);
  const japon = calcularFondos(mA, '2027-01-15').find((f) => f.id === 'fondo-japon');
  assert.equal(japon.abonos, 150000); // 130,000 + 20,000; la copia de 110,000 no suma
  assert.equal(japon.actual, 950000);
  assert.equal(japon.movimientos, 3); // m1, copia y m2 del Fondo Japón
  assert.equal(japon.enConflicto, 1);
  mA.plan = crearPlan({ nombre: 'Plan', fondoId: 'fondo-japon', metas: [{ desde: '2027-01-01', monto: 400000 }] }, { id: 'p', ahora: AHORA });
  const rp = resumenPlan(mA, '2027-01', '2027-01-31');
  assert.equal(rp.ahorroMes, 150000);
  assert.deepEqual(rp.ahorroMesDetalle, { egresos: 0, abonos: 150000, retiros: 0 });

  // Re-sincronizar con el resultado como base no duplica nada.
  const otra = fusionarDocumentos3(mA, mB, mA);
  assert.equal(otra.fondoMovimientos.length, 4);
  assert.equal(otra.fondoMovimientos.filter((x) => x.conflicto).length, 1);
});

test('fusionarDocumentos3: borrar un movimiento mientras el otro lo edita conserva la edición marcada', () => {
  const base = datosConFondos();
  base.fondoMovimientos = [mov('m1', 'fondo-japon', 'abono', 100000, '2027-01-10')];

  const local = clon(base);
  local.fondoMovimientos = [];
  local.eliminados = [{ tipo: 'fondoMovimiento', id: 'm1', eliminadoEn: '2027-01-11T10:00:00.000Z' }];

  const remoto = clon(base);
  remoto.fondoMovimientos[0].monto = 140000;
  remoto.fondoMovimientos[0].actualizadoEn = '2027-01-11T10:02:00.000Z';

  const mA = fusionarDocumentos3(local, remoto, base);
  const mB = fusionarDocumentos3(remoto, local, base);
  assert.equal(documentosIguales(mA, mB), true);
  assert.equal(mA.fondoMovimientos.length, 1);
  assert.equal(mA.fondoMovimientos[0].monto, 140000);
  assert.equal(mA.fondoMovimientos[0].conflicto, true);
  // Una edición revivida contra un borrado conserva el id original: sí cuenta.
  assert.equal(esCopiaConflicto(mA.fondoMovimientos[0]), false);
  const japon = calcularFondos(mA, '2027-01-15').find((f) => f.id === 'fondo-japon');
  assert.equal(japon.actual, 800000 + 140000);
  assert.equal(japon.enConflicto, 0);
});

test('fusionarDatos: fusiona movimientos de fondo al importar', () => {
  const actuales = crearDatosVacios();
  actuales.fondoMovimientos = [mov('m1', 'fondo-japon', 'abono', 100000, '2027-01-10')];
  const importados = crearDatosVacios();
  importados.fondoMovimientos = [
    mov('m1', 'fondo-japon', 'abono', 150000, '2027-01-10', { actualizadoEn: '2027-01-10T12:00:00.000Z' }),
    mov('m2', 'fondo-emergencia', 'abono', 50000, '2027-01-11'),
  ];
  const r = fusionarDatos(actuales, importados);
  assert.deepEqual(r.datos.fondoMovimientos.map((x) => x.id), ['m1', 'm2']);
  assert.equal(r.datos.fondoMovimientos.find((x) => x.id === 'm1').monto, 150000);
});

// ---------------------------------------------------------------------------
// Respaldo y validación
// ---------------------------------------------------------------------------

test('validarDatosGuardados, validarRespaldo y respaldo con integridad aceptan movimientos de fondo', async () => {
  const datos = datosConFondos();
  datos.fondoMovimientos = [mov('m1', 'fondo-japon', 'abono', 150000, '2027-01-10')];

  assert.equal(validarDatosGuardados(datos).valido, true);
  assert.equal(validarRespaldo(JSON.stringify(datos)).valido, true);

  const paquete = await empaquetarRespaldo(datos, { exportadoEn: '2027-01-15T12:00:00.000Z' });
  const verificado = await verificarIntegridadRespaldo(paquete.json);
  assert.equal(verificado.valido, true);
  assert.equal(verificado.verificado, true);
  assert.equal(verificado.datos.fondoMovimientos.length, 1);

  // Documentos anteriores (v3) sin el campo siguen siendo válidos.
  const v3 = {
    version: 3,
    configuracion: { moneda: 'MXN' },
    categoriasIngresos: [],
    categoriasEgresos: [],
    ingresos: [],
    egresos: [],
    pendientes: [],
    reglasRecurrentes: [],
  };
  assert.equal(validarDatosGuardados(v3).valido, true);
  assert.equal(validarRespaldo(JSON.stringify(v3)).valido, true);
});

test('validarDatosGuardados y validarRespaldo rechazan movimientos de fondo mal formados', () => {
  const base = datosConFondos();
  const bueno = mov('m1', 'fondo-japon', 'abono', 150000, '2027-01-10');

  const invalidos = [
    { ...bueno, tipo: 'otro' },
    { ...bueno, monto: 0 },
    { ...bueno, monto: 10.5 },
    { ...bueno, monto: -100 },
    { ...bueno, fondoId: '' },
    { ...bueno, fecha: 'enero' },
    { ...bueno, fecha: '' },
  ];
  for (const malo of invalidos) {
    const d = clon(base);
    d.fondoMovimientos = [malo];
    assert.equal(validarDatosGuardados(d).valido, false);
    assert.equal(validarRespaldo(JSON.stringify(d)).valido, false);
  }

  const noLista = clon(base);
  noLista.fondoMovimientos = 'no es lista';
  assert.equal(validarDatosGuardados(noLista).valido, false);
  assert.equal(validarRespaldo(JSON.stringify(noLista)).valido, false);
});
