import assert from 'node:assert/strict';
import test from 'node:test';

import {
  PERSONAS,
  VERSION_ESQUEMA,
  etiquetaPersona,
  normalizarPersona,
  crearDatosVacios,
  migrar,
  crearIngreso,
  crearEgreso,
  crearReglaRecurrente,
  actualizarReglaRecurrente,
  crearFondo,
  calcularFondos,
  mesesHasta,
  resumenPorPersona,
  generarCSV,
  generarRecurrentesPendientes,
  proximasOcurrencias,
  fusionarDatos,
  validarRespaldo,
  validarDatosGuardados,
  eliminarCategoria,
  serializarRespaldo,
} from '../core.js';

const AHORA = new Date(2027, 0, 15, 12, 0, 0);
const HOY = '2027-01-15';

// ---------------------------------------------------------------------------
// Personas
// ---------------------------------------------------------------------------

test('persona: etiquetas y normalización', () => {
  assert.equal(PERSONAS.length, 3);
  assert.equal(etiquetaPersona('el'), 'Dani 🐥');
  assert.equal(etiquetaPersona('ella'), 'Pris ❤️');
  assert.equal(etiquetaPersona('comun'), 'Común');
  assert.equal(etiquetaPersona(undefined), 'Común');
  assert.equal(normalizarPersona('otra'), 'comun');
});

test('crearIngreso y crearEgreso: persona por defecto y explícita', () => {
  const ing = crearIngreso(
    { monto: 1830000, fecha: HOY, categoriaId: 'cat-ing-trabajo' },
    { ahora: AHORA, hoy: HOY }
  );
  assert.equal(ing.persona, 'comun');

  const egr = crearEgreso(
    { monto: 50000, fecha: HOY, categoriaId: 'cat-egr-alimentacion', persona: 'ella' },
    { ahora: AHORA, hoy: HOY }
  );
  assert.equal(egr.persona, 'ella');
  assert.equal(egr.reglaId, null);

  assert.throws(
    () => crearEgreso(
      { monto: 100, fecha: HOY, categoriaId: 'cat-egr-alimentacion', persona: 'otro' },
      { ahora: AHORA, hoy: HOY }
    ),
    /persona/i
  );
});

test('migrar v1 → v2: agrega persona, tipo de regla y fondos sin perder datos', () => {
  const v1 = {
    version: 1,
    configuracion: { moneda: 'MXN', tema: 'auto', locale: 'es-MX' },
    categoriasIngresos: [{ id: 'cat-ing-otros', nombre: 'Otros' }],
    categoriasEgresos: [{ id: 'cat-egr-otros', nombre: 'Otros' }],
    presupuestos: { 'cat-egr-otros': 100000 },
    ingresos: [{ id: 'i1', monto: 1000, fecha: '2026-11-01', categoriaId: 'cat-ing-otros', nota: '' }],
    egresos: [{ id: 'e1', monto: 500, fecha: '2026-11-01', categoriaId: 'cat-egr-otros', nota: '' }],
    pendientes: [{ id: 'p1', titulo: 'Algo', estado: 'pendiente' }],
    reglasRecurrentes: [{ id: 'r1', monto: 1000, categoriaId: 'cat-ing-otros', frecuencia: 'mensual', fechaInicio: '2026-11-01', activa: true, omitidas: [] }],
  };

  const m = migrar(v1);
  assert.equal(m.version, VERSION_ESQUEMA);
  assert.equal(m.version, 5);
  assert.equal(m.ingresos[0].persona, 'comun');
  assert.equal(m.egresos[0].persona, 'comun');
  assert.equal(m.egresos[0].monto, 500);
  assert.equal(m.reglasRecurrentes[0].tipo, 'ingreso');
  assert.equal(m.reglasRecurrentes[0].persona, 'comun');
  assert.deepEqual(m.fondos, []);
  assert.deepEqual(m.fondoMovimientos, []);
  assert.deepEqual(m.cotizacionesVuelo, []);
  assert.equal(m.presupuestos['cat-egr-otros'], 100000);

  // Idempotente y conserva persona ya asignada
  const conPersona = migrar(m);
  assert.equal(conPersona.ingresos[0].persona, 'comun');
  assert.equal(conPersona.version, 5);
});

test('migrar: respeta persona y tipo ya guardados', () => {
  const m = migrar({
    version: 2,
    configuracion: { moneda: 'MXN' },
    categoriasIngresos: [],
    categoriasEgresos: [],
    ingresos: [{ id: 'i1', monto: 100, fecha: '2026-11-01', categoriaId: 'cat-ing-otros', persona: 'el' }],
    egresos: [],
    pendientes: [],
    reglasRecurrentes: [{ id: 'r1', tipo: 'egreso', monto: 100, categoriaId: 'cat-egr-otros', persona: 'ella', frecuencia: 'mensual', fechaInicio: '2026-11-01', activa: true }],
    fondos: [{ id: 'f1', nombre: 'Fondo', categoriaId: 'cat-egr-otros', saldoInicial: 100, objetivo: 1000, fechaObjetivo: '' }],
  });
  assert.equal(m.ingresos[0].persona, 'el');
  assert.equal(m.reglasRecurrentes[0].tipo, 'egreso');
  assert.equal(m.reglasRecurrentes[0].persona, 'ella');
  assert.equal(m.fondos.length, 1);
  assert.equal(m.fondos[0].nombre, 'Fondo');
});

// ---------------------------------------------------------------------------
// Reglas recurrentes de egreso
// ---------------------------------------------------------------------------

test('crearReglaRecurrente: tipo egreso y persona', () => {
  const regla = crearReglaRecurrente(
    {
      monto: 1120000,
      categoriaId: 'cat-egr-hogar',
      nota: 'Renta',
      frecuencia: 'mensual',
      fechaInicio: '2027-01-01',
      tipo: 'egreso',
      persona: 'comun',
    },
    { id: 'r-renta', ahora: AHORA }
  );
  assert.equal(regla.tipo, 'egreso');
  assert.equal(regla.persona, 'comun');
  assert.equal(regla.monto, 1120000);
  assert.throws(
    () => crearReglaRecurrente({ monto: 1, categoriaId: 'x', fechaInicio: HOY, frecuencia: 'mensual', tipo: 'otro' }),
    /tipo/i
  );
});

test('actualizarReglaRecurrente: edita monto, categoría, frecuencia, persona y nota conservando el estado', () => {
  const regla = crearReglaRecurrente(
    { monto: 1120000, categoriaId: 'cat-egr-hogar', nota: 'Renta', frecuencia: 'mensual', fechaInicio: '2027-01-01', tipo: 'egreso', persona: 'comun' },
    { id: 'r-renta', ahora: AHORA }
  );
  regla.omitidas = ['2027-02-01'];
  regla.activa = false;
  const nuevaFecha = new Date(2027, 5, 1, 12, 0, 0);

  const editada = actualizarReglaRecurrente(regla, {
    monto: 1200000,
    categoriaId: 'cat-egr-otra',
    frecuencia: 'quincenal',
    persona: 'ella',
    nota: '  Renta 2028  ',
  }, { ahora: nuevaFecha });

  assert.equal(editada.id, 'r-renta');
  assert.equal(editada.tipo, 'egreso');
  assert.equal(editada.monto, 1200000);
  assert.equal(editada.categoriaId, 'cat-egr-otra');
  assert.equal(editada.frecuencia, 'quincenal');
  assert.equal(editada.persona, 'ella');
  assert.equal(editada.nota, 'Renta 2028');
  assert.equal(editada.fechaInicio, '2027-01-01');
  assert.equal(editada.activa, false);
  assert.deepEqual(editada.omitidas, ['2027-02-01']);
  assert.equal(editada.creadoEn, regla.creadoEn);
  assert.equal(editada.actualizadoEn, nuevaFecha.toISOString());

  // No muta la regla original y acepta cambios parciales.
  assert.equal(regla.monto, 1120000);
  assert.equal(regla.nota, 'Renta');
  const soloMonto = actualizarReglaRecurrente(editada, { monto: 900000 }, { ahora: nuevaFecha });
  assert.equal(soloMonto.monto, 900000);
  assert.equal(soloMonto.nota, 'Renta 2028');

  // Validaciones.
  assert.throws(() => actualizarReglaRecurrente(regla, { monto: 0 }), /monto/i);
  assert.throws(() => actualizarReglaRecurrente(regla, { monto: 1.5 }), /monto/i);
  assert.throws(() => actualizarReglaRecurrente(regla, { monto: 999999999999 }), /máximo/i);
  assert.throws(() => actualizarReglaRecurrente(regla, { categoriaId: '' }), /categoría/i);
  assert.throws(() => actualizarReglaRecurrente(regla, { frecuencia: 'diaria' }), /frecuencia/i);
  assert.throws(() => actualizarReglaRecurrente(regla, { persona: 'otro' }), /persona/i);
  assert.throws(() => actualizarReglaRecurrente(regla, { tipo: 'otro' }), /tipo/i);
  assert.throws(() => actualizarReglaRecurrente(regla, { fechaInicio: '' }), /fecha de inicio/i);
  assert.throws(() => actualizarReglaRecurrente(null, { monto: 1 }), /regla/i);
});

test('generarRecurrentesPendientes: tras editar la regla, los movimientos nuevos usan el monto nuevo y los ya generados se conservan', () => {
  const datos = crearDatosVacios();
  datos.reglasRecurrentes = [
    crearReglaRecurrente(
      { monto: 1120000, categoriaId: 'cat-egr-hogar', nota: 'Renta', frecuencia: 'mensual', fechaInicio: '2027-01-01', tipo: 'egreso', persona: 'comun' },
      { id: 'r-renta', ahora: AHORA }
    ),
  ];

  const enero = generarRecurrentesPendientes(datos, '2027-01-31');
  assert.equal(enero.generados, 1);
  assert.equal(enero.datos.egresos[0].monto, 1120000);

  // La renta sube a partir de febrero.
  const reglaEditada = actualizarReglaRecurrente(
    enero.datos.reglasRecurrentes[0],
    { monto: 1200000, nota: 'Renta aumentó' },
    { ahora: new Date(2027, 1, 1, 12, 0, 0) }
  );
  const datosFebrero = { ...enero.datos, reglasRecurrentes: [reglaEditada] };
  const febrero = generarRecurrentesPendientes(datosFebrero, '2027-02-28');
  assert.equal(febrero.generados, 1);

  const movEnero = febrero.datos.egresos.find((e) => e.fecha === '2027-01-01');
  const movFebrero = febrero.datos.egresos.find((e) => e.fecha === '2027-02-01');
  assert.equal(movEnero.monto, 1120000); // el ya registrado no se modifica
  assert.equal(movEnero.nota, 'Renta (recurrente)');
  assert.equal(movFebrero.monto, 1200000);
  assert.equal(movFebrero.nota, 'Renta aumentó (recurrente)');
  assert.equal(movFebrero.reglaId, 'r-renta');

  // Idempotente tras la edición.
  const otraVez = generarRecurrentesPendientes(febrero.datos, '2027-02-28');
  assert.equal(otraVez.generados, 0);
});

test('generarRecurrentesPendientes: genera egresos recurrentes e ingresos a la vez', () => {
  const datos = crearDatosVacios();
  datos.reglasRecurrentes = [
    crearReglaRecurrente(
      { monto: 1830000, categoriaId: 'cat-ing-trabajo', nota: 'Sueldo', frecuencia: 'mensual', fechaInicio: '2027-01-01' },
      { id: 'r-ing', ahora: AHORA }
    ),
    crearReglaRecurrente(
      { monto: 1120000, categoriaId: 'cat-egr-hogar', nota: 'Renta', frecuencia: 'mensual', fechaInicio: '2027-01-01', tipo: 'egreso' },
      { id: 'r-renta', ahora: AHORA }
    ),
    crearReglaRecurrente(
      { monto: 350000, categoriaId: 'cat-egr-salud', nota: 'Consultorio', frecuencia: 'mensual', fechaInicio: '2027-01-01', tipo: 'egreso', persona: 'ella' },
      { id: 'r-cons', ahora: AHORA }
    ),
  ];

  const r = generarRecurrentesPendientes(datos, '2027-02-10');
  assert.equal(r.generados, 6); // 2 meses × 3 reglas
  assert.equal(r.generadosIngresos, 2);
  assert.equal(r.generadosEgresos, 4);
  assert.equal(r.datos.ingresos.length, 2);
  assert.equal(r.datos.egresos.length, 4);

  const rentaEnero = r.datos.egresos.find((e) => e.reglaId === 'r-renta' && e.fecha === '2027-01-01');
  assert.ok(rentaEnero);
  assert.equal(rentaEnero.monto, 1120000);
  assert.equal(rentaEnero.persona, 'comun');
  assert.equal(rentaEnero.nota, 'Renta (recurrente)');
  assert.equal(rentaEnero.autoGenerado, true);

  const cons = r.datos.egresos.find((e) => e.reglaId === 'r-cons' && e.fecha === '2027-02-01');
  assert.equal(cons.persona, 'ella');

  // Idempotente: correr otra vez no duplica
  const r2 = generarRecurrentesPendientes(r.datos, '2027-02-10');
  assert.equal(r2.generados, 0);
  assert.equal(r2.datos.egresos.length, 4);
});

test('generarRecurrentesPendientes: regla de egreso inactiva no genera', () => {
  const datos = crearDatosVacios();
  const regla = crearReglaRecurrente(
    { monto: 13000, categoriaId: 'cat-egr-entretenimiento', nota: 'Suscripciones', frecuencia: 'mensual', fechaInicio: '2027-01-01', tipo: 'egreso' },
    { id: 'r-subs', ahora: AHORA }
  );
  regla.activa = false;
  datos.reglasRecurrentes = [regla];
  const r = generarRecurrentesPendientes(datos, '2027-01-15');
  assert.equal(r.generados, 0);
  assert.equal(r.datos.egresos.length, 0);
});

test('proximasOcurrencias: incluye tipo y persona', () => {
  const reglas = [
    { id: 'r1', tipo: 'egreso', persona: 'ella', monto: 350000, categoriaId: 'cat-egr-salud', nota: 'Consultorio', frecuencia: 'mensual', fechaInicio: '2027-01-01', activa: true, omitidas: [] },
    { id: 'r2', monto: 1830000, categoriaId: 'cat-ing-trabajo', nota: 'Sueldo', frecuencia: 'mensual', fechaInicio: '2027-01-01', activa: true, omitidas: [] },
  ];
  const p = proximasOcurrencias(reglas, '2027-01-30', 7);
  const egreso = p.find((x) => x.reglaId === 'r1');
  const ingreso = p.find((x) => x.reglaId === 'r2');
  assert.equal(egreso.tipo, 'egreso');
  assert.equal(egreso.persona, 'ella');
  assert.equal(ingreso.tipo, 'ingreso');
  assert.equal(ingreso.persona, 'comun');
});

// ---------------------------------------------------------------------------
// Resumen por persona
// ---------------------------------------------------------------------------

test('resumenPorPersona: suma ingresos y egresos del mes por persona', () => {
  const datos = crearDatosVacios();
  datos.ingresos = [
    { id: 'i1', monto: 1830000, fecha: '2027-01-15', categoriaId: 'cat-ing-trabajo', persona: 'el' },
    { id: 'i2', monto: 1800000, fecha: '2027-01-10', categoriaId: 'cat-ing-trabajo', persona: 'ella' },
    { id: 'i3', monto: 500000, fecha: '2027-02-01', categoriaId: 'cat-ing-trabajo', persona: 'ella' },
  ];
  datos.egresos = [
    { id: 'e1', monto: 200000, fecha: '2027-01-05', categoriaId: 'cat-egr-alimentacion', persona: 'comun' },
    { id: 'e2', monto: 50000, fecha: '2027-01-06', categoriaId: 'cat-egr-transporte', persona: 'el' },
  ];
  const r = resumenPorPersona(datos, '2027-01');
  assert.equal(r.length, 3);
  const el = r.find((x) => x.persona === 'el');
  const ella = r.find((x) => x.persona === 'ella');
  const comun = r.find((x) => x.persona === 'comun');
  assert.deepEqual(el, { persona: 'el', nombre: 'Dani 🐥', ingresos: 1830000, egresos: 50000, balance: 1780000 });
  assert.deepEqual(ella, { persona: 'ella', nombre: 'Pris ❤️', ingresos: 1800000, egresos: 0, balance: 1800000 });
  assert.deepEqual(comun, { persona: 'comun', nombre: 'Común', ingresos: 0, egresos: 200000, balance: -200000 });
  // Movimientos antiguos sin persona cuentan como comunes
  datos.egresos.push({ id: 'e3', monto: 10000, fecha: '2027-01-07', categoriaId: 'cat-egr-otros' });
  const r2 = resumenPorPersona(datos, '2027-01');
  assert.equal(r2.find((x) => x.persona === 'comun').egresos, 210000);
});

// ---------------------------------------------------------------------------
// Fondos
// ---------------------------------------------------------------------------

test('crearFondo: validaciones y campos', () => {
  const fondo = crearFondo(
    { nombre: 'Fondo Japón', categoriaId: 'cat-egr-ahorro', saldoInicial: 800000, objetivo: 12300000, fechaObjetivo: '2028-05-15', nota: 'Meta' },
    { id: 'f1', ahora: AHORA }
  );
  assert.equal(fondo.id, 'f1');
  assert.equal(fondo.nombre, 'Fondo Japón');
  assert.equal(fondo.saldoInicial, 800000);
  assert.equal(fondo.objetivo, 12300000);
  assert.equal(fondo.fechaObjetivo, '2028-05-15');
  assert.equal(fondo.nota, 'Meta');
  assert.ok(fondo.creadoEn);

  assert.throws(() => crearFondo({ nombre: '  ', categoriaId: 'c', objetivo: 100 }), /nombre/i);
  assert.throws(() => crearFondo({ nombre: 'X', categoriaId: '', objetivo: 100 }), /categoría/i);
  assert.throws(() => crearFondo({ nombre: 'X', categoriaId: 'c', objetivo: 0 }), /objetivo/i);
  assert.throws(() => crearFondo({ nombre: 'X', categoriaId: 'c', objetivo: 100, saldoInicial: -1 }), /saldo/i);
  assert.throws(() => crearFondo({ nombre: 'X', categoriaId: 'c', objetivo: 100, fechaObjetivo: 'mayo' }), /fecha/i);
});

test('mesesHasta: diferencia en meses', () => {
  assert.equal(mesesHasta('2026-12-28', '2028-05-15'), 17);
  assert.equal(mesesHasta('2027-01-15', '2027-01-10'), 0);
  assert.equal(mesesHasta('2027-01-15', '2027-03-15'), 2);
  assert.equal(mesesHasta('fecha', '2027-03-15'), null);
});

test('calcularFondos: saldo inicial + egresos de su categoría, avance y sugerido mensual', () => {
  const datos = crearDatosVacios();
  datos.fondos = [
    crearFondo(
      { nombre: 'Fondo Japón', categoriaId: 'cat-egr-ahorro', saldoInicial: 800000, objetivo: 12300000, fechaObjetivo: '2028-05-15' },
      { id: 'f1', ahora: AHORA }
    ),
  ];
  datos.egresos = [
    { id: 'e1', monto: 400000, fecha: '2027-01-05', categoriaId: 'cat-egr-ahorro', persona: 'comun' },
    { id: 'e2', monto: 600000, fecha: '2027-02-05', categoriaId: 'cat-egr-ahorro', persona: 'comun' },
    { id: 'e3', monto: 999999, fecha: '2027-02-06', categoriaId: 'cat-egr-otros', persona: 'comun' },
  ];

  const [f] = calcularFondos(datos, '2028-01-15');
  assert.equal(f.actual, 1800000); // 8,000 + 4,000 + 6,000
  assert.equal(f.aportado, 1000000);
  assert.equal(f.faltante, 10500000);
  assert.equal(f.porcentaje, 15);
  assert.equal(f.mesesRestantes, 4); // ene → may = 4
  assert.equal(f.sugeridoMensual, Math.ceil(10500000 / 4));
  assert.equal(f.completo, false);

  // Sin fecha objetivo: se sugiere el faltante completo
  datos.fondos.push(crearFondo({ nombre: 'Sin fecha', categoriaId: 'cat-egr-ropa', saldoInicial: 0, objetivo: 100000 }, { id: 'f2', ahora: AHORA }));
  const [, f2] = calcularFondos(datos, '2028-01-15');
  assert.equal(f2.mesesRestantes, null);
  assert.equal(f2.sugeridoMensual, 100000);
});

test('calcularFondos: fondo completo al 100%', () => {
  const datos = crearDatosVacios();
  datos.fondos = [crearFondo({ nombre: 'Meta', categoriaId: 'cat-egr-ahorro', saldoInicial: 0, objetivo: 50000 }, { id: 'f1', ahora: AHORA })];
  datos.egresos = [{ id: 'e1', monto: 60000, fecha: '2027-01-05', categoriaId: 'cat-egr-ahorro' }];
  const [f] = calcularFondos(datos, '2027-01-15');
  assert.equal(f.completo, true);
  assert.equal(f.porcentaje, 100);
  assert.equal(f.faltante, 0);
  assert.equal(f.sugeridoMensual, 0);
});

test('eliminarCategoria: bloquea si un fondo usa la categoría', () => {
  const datos = crearDatosVacios();
  datos.categoriasEgresos.push({ id: 'cat-egr-ahorro-japon', nombre: 'Ahorro Japón', color: '#000000', sistema: false });
  datos.fondos = [crearFondo({ nombre: 'Fondo Japón', categoriaId: 'cat-egr-ahorro-japon', objetivo: 100000 }, { id: 'f1', ahora: AHORA })];
  assert.throws(
    () => eliminarCategoria(datos, 'cat-egr-ahorro-japon', 'egresos'),
    /fondo vinculado/i
  );
});

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

test('generarCSV: encabezado, orden, montos con decimales y etiquetas', () => {
  const datos = crearDatosVacios();
  datos.categoriasEgresos = [{ id: 'cat-egr-super', nombre: 'Súper, "despensa"', color: '#000000', sistema: false }];
  datos.ingresos = [
    { id: 'i1', monto: 1830000, fecha: '2027-01-15', categoriaId: 'cat-ing-trabajo', persona: 'el', nota: 'Sueldo, enero' },
  ];
  datos.egresos = [
    { id: 'e1', monto: 85050, fecha: '2027-01-05', categoriaId: 'cat-egr-super', persona: 'ella', nota: 'Compra "semanal"\ncon salto' },
  ];
  const csv = generarCSV(datos);
  const lineas = csv.trimEnd().split('\r\n');
  assert.equal(lineas[0], 'Fecha,Tipo,Categoría,Monto,Persona,Nota');
  assert.equal(lineas.length, 3);
  assert.equal(lineas[1], '2027-01-05,Egreso,"Súper, ""despensa""",850.50,Pris ❤️,"Compra ""semanal""\ncon salto"');
  assert.equal(lineas[2], '2027-01-15,Ingreso,Trabajo,18300.00,Dani 🐥,"Sueldo, enero"');
  assert.ok(csv.endsWith('\r\n'));
});

test('generarCSV: sin movimientos solo devuelve encabezado', () => {
  assert.equal(generarCSV(crearDatosVacios()), 'Fecha,Tipo,Categoría,Monto,Persona,Nota\r\n');
});

// ---------------------------------------------------------------------------
// Respaldo, validación y fusión con fondos
// ---------------------------------------------------------------------------

test('validarRespaldo y validarDatosGuardados: aceptan v1 sin fondos y v2 con fondos', () => {
  const v1 = {
    version: 1,
    configuracion: { moneda: 'MXN' },
    categoriasIngresos: [],
    categoriasEgresos: [],
    ingresos: [],
    egresos: [],
    pendientes: [],
    reglasRecurrentes: [],
  };
  assert.equal(validarRespaldo(JSON.stringify(v1)).valido, true);
  assert.equal(validarDatosGuardados(v1).valido, true);

  const v2 = crearDatosVacios();
  v2.fondos.push(crearFondo({ nombre: 'Fondo Japón', categoriaId: 'cat-egr-ahorro', saldoInicial: 800000, objetivo: 12300000 }, { id: 'f1', ahora: AHORA }));
  assert.equal(validarRespaldo(serializarRespaldo(v2)).valido, true);
  assert.equal(validarDatosGuardados(v2).valido, true);

  const malo = crearDatosVacios();
  malo.fondos = [{ id: 'f', nombre: '', categoriaId: 'x', objetivo: 0 }];
  assert.equal(validarRespaldo(JSON.stringify(malo)).valido, false);
  assert.equal(validarDatosGuardados(malo).valido, false);
});

test('fusionarDatos: fusiona fondos y conserva los existentes', () => {
  const actuales = crearDatosVacios();
  actuales.fondos = [crearFondo({ nombre: 'Fondo Japón', categoriaId: 'cat-egr-ahorro', saldoInicial: 800000, objetivo: 12300000 }, { id: 'f1', ahora: new Date('2027-01-01T10:00:00Z') })];

  const importados = crearDatosVacios();
  importados.fondos = [
    { ...crearFondo({ nombre: 'Fondo Japón', categoriaId: 'cat-egr-ahorro', saldoInicial: 900000, objetivo: 12300000 }, { id: 'f1', ahora: new Date('2027-01-02T10:00:00Z') }) },
    crearFondo({ nombre: 'Respaldo', categoriaId: 'cat-egr-otros', saldoInicial: 5000000, objetivo: 5000000 }, { id: 'f2', ahora: AHORA }),
  ];

  const { datos, resumen } = fusionarDatos(actuales, importados);
  assert.equal(datos.fondos.length, 2);
  assert.equal(datos.fondos.find((f) => f.id === 'f1').saldoInicial, 900000); // gana el más reciente
  assert.ok(datos.fondos.find((f) => f.id === 'f2'));
  assert.equal(resumen.agregados, 1);
  assert.equal(resumen.actualizados, 1);
});
