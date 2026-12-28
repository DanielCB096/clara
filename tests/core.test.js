import assert from 'node:assert/strict';
import test from 'node:test';

import {
  aCentavos,
  formatearMonto,
  hoyLocal,
  mesDe,
  sumarDias,
  ultimoDiaDelMes,
  compararFechas,
  CATEGORIAS_INGRESOS_DEFAULT,
  CATEGORIAS_EGRESOS_DEFAULT,
  idOtros,
  VERSION_ESQUEMA,
  crearDatosVacios,
  migrar,
  crearIngreso,
  crearEgreso,
  crearPendiente,
  crearReglaRecurrente,
  filtrarIngresos,
  filtrarEgresos,
  filtrarPendientes,
  ordenarPendientes,
  ordenarEgresos,
  ordenarIngresos,
  balanceMensual,
  gastosPorCategoria,
  porcentajePresupuesto,
  nivelAlerta,
  resumenPresupuestos,
  calcularOcurrencias,
  generarRecurrentesPendientes,
  necesitaRespaldo,
  categoriasFrecuentes,
  movimientoReciente,
  empaquetarRespaldo,
  verificarIntegridadRespaldo,
  calcularChecksum,
  diasDesde,
  crearDatosDemo,
  resumenSemanal,
  tamanoJson,
  usoAlmacenamiento,
  formatearBytes,
  proximasOcurrencias,
  nombreCategoriaDuplicado,
  eliminarCategoria,
  serializarRespaldo,
  validarRespaldo,
  fusionarDatos,
  mesAnterior,
  mesSiguiente,
} from '../core.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const HOY = '2026-11-18';
const AHORA = new Date(2026, 10, 18, 12, 0, 0); // 18 nov 2026, mediodía
const AHORA_NOCHE = new Date(2026, 10, 18, 23, 30, 0); // 23:30

function ingresoFijo(id, monto, fecha, categoriaId = 'cat-ing-trabajo') {
  return crearIngreso(
    { monto, fecha, categoriaId, nota: '' },
    { id, ahora: AHORA, hoy: HOY }
  );
}

function egresoFijo(id, monto, fecha, categoriaId = 'cat-egr-alimentacion') {
  return crearEgreso(
    { monto, fecha, categoriaId, nota: '' },
    { id, ahora: AHORA, hoy: HOY }
  );
}

// ---------------------------------------------------------------------------
// aCentavos y formatearMonto
// ---------------------------------------------------------------------------

test('aCentavos: decimales con punto', () => {
  assert.equal(aCentavos('850.5'), 85050);
  assert.equal(aCentavos('1000'), 100000);
  assert.equal(aCentavos('0.01'), 1);
});

test('aCentavos: coma como decimal', () => {
  assert.equal(aCentavos('850,50'), 85050);
  assert.equal(aCentavos('1000,00'), 100000);
});

test('aCentavos: separador de miles con punto y decimal con coma', () => {
  assert.equal(aCentavos('1.250,75'), 125075);
});

test('aCentavos: separador de miles con coma y decimal con punto', () => {
  assert.equal(aCentavos('1,250.75'), 125075);
});

test('aCentavos: entradas inválidas', () => {
  assert.equal(aCentavos(''), null);
  assert.equal(aCentavos('abc'), null);
  assert.equal(aCentavos('0'), null);
  assert.equal(aCentavos('-100'), null);
  assert.equal(aCentavos(null), null);
  assert.equal(aCentavos(undefined), null);
});

test('aCentavos: 0.1 + 0.2 sin error de flotante', () => {
  // 0.1 = 10 centavos, 0.2 = 20 centavos
  const a = aCentavos('0.1');
  const b = aCentavos('0.2');
  assert.equal(a + b, 30); // 30 centavos = 0.30 exacto
});

test('aCentavos: monto máximo', () => {
  assert.equal(aCentavos('999999999.99'), 99999999999);
  assert.equal(aCentavos('1000000000'), null); // excede
});

test('formatearMonto: formato correcto', () => {
  assert.equal(formatearMonto(300000, 'MXN'), '$3,000.00');
  assert.equal(formatearMonto(85050, 'MXN'), '$850.50');
  assert.equal(formatearMonto(0, 'MXN'), '$0.00');
});

test('formatearMonto: diferentes monedas', () => {
  // El formato exacto depende del locale del sistema; verificamos que produce salida válida
  const usd = formatearMonto(100000, 'USD', 'en-US');
  assert.ok(usd.includes('1') && usd.includes('000'));
  const eur = formatearMonto(100000, 'EUR', 'es-MX');
  assert.ok(eur.includes('1') && eur.includes('000'));
  // MXN con locale predeterminado
  const mxn = formatearMonto(50000);
  assert.ok(mxn.includes('500'));
});

// ---------------------------------------------------------------------------
// Fechas
// ---------------------------------------------------------------------------

test('hoyLocal: fecha normal', () => {
  assert.equal(hoyLocal(AHORA), '2026-11-18');
});

test('hoyLocal: 23:30 no cambia de día', () => {
  assert.equal(hoyLocal(AHORA_NOCHE), '2026-11-18');
});

test('hoyLocal: primer día del mes', () => {
  const d = new Date(2026, 0, 1, 0, 0, 0);
  assert.equal(hoyLocal(d), '2026-01-01');
});

test('mesDe: extrae YYYY-MM', () => {
  assert.equal(mesDe('2026-11-18'), '2026-11');
  assert.equal(mesDe('2026-01-01'), '2026-01');
});

test('sumarDias: suma correcta', () => {
  assert.equal(sumarDias('2026-11-18', 7), '2026-11-25');
  assert.equal(sumarDias('2026-11-30', 1), '2026-12-01');
  assert.equal(sumarDias('2026-12-31', 1), '2027-01-01');
});

test('ultimoDiaDelMes: meses comunes', () => {
  assert.equal(ultimoDiaDelMes('2026-01'), '2026-01-31');
  assert.equal(ultimoDiaDelMes('2026-02'), '2026-02-28');
  assert.equal(ultimoDiaDelMes('2024-02'), '2024-02-29'); // bisiesto
  assert.equal(ultimoDiaDelMes('2026-04'), '2026-04-30');
});

test('compararFechas: orden correcto', () => {
  assert.equal(compararFechas('2026-11-01', '2026-11-02'), -1);
  assert.equal(compararFechas('2026-11-02', '2026-11-01'), 1);
  assert.equal(compararFechas('2026-11-01', '2026-11-01'), 0);
  assert.equal(compararFechas('', '2026-11-01'), -1);
  assert.equal(compararFechas('2026-11-01', ''), 1);
  assert.equal(compararFechas('', ''), 0);
});

// ---------------------------------------------------------------------------
// Balance mensual
// ---------------------------------------------------------------------------

test('balanceMensual: ingresos menos egresos', () => {
  const ingresos = [ingresoFijo('1', 300000, '2026-11-01'), ingresoFijo('2', 50000, '2026-11-15')];
  const egresos = [egresoFijo('3', 85050, '2026-11-03'), egresoFijo('4', 200000, '2026-11-10')];

  const resultado = balanceMensual(ingresos, egresos, '2026-11');
  assert.equal(resultado.totalIngresos, 350000);
  assert.equal(resultado.totalEgresos, 285050);
  assert.equal(resultado.balance, 64950);
});

test('balanceMensual: mes vacío', () => {
  const resultado = balanceMensual([], [], '2026-11');
  assert.equal(resultado.totalIngresos, 0);
  assert.equal(resultado.totalEgresos, 0);
  assert.equal(resultado.balance, 0);
});

test('balanceMensual: ignora movimientos de otros meses', () => {
  const ingresos = [ingresoFijo('1', 300000, '2026-10-01')];
  const egresos = [egresoFijo('2', 50000, '2026-10-15')];

  const resultado = balanceMensual(ingresos, egresos, '2026-11');
  assert.equal(resultado.totalIngresos, 0);
  assert.equal(resultado.totalEgresos, 0);
});

// ---------------------------------------------------------------------------
// Filtro por mes y categoría
// ---------------------------------------------------------------------------

test('filtrarIngresos: por mes', () => {
  const ingresos = [
    ingresoFijo('1', 100000, '2026-11-01'),
    ingresoFijo('2', 200000, '2026-10-15'),
  ];
  assert.equal(filtrarIngresos(ingresos, '2026-11').length, 1);
  assert.equal(filtrarIngresos(ingresos, '2026-10').length, 1);
  assert.equal(filtrarIngresos(ingresos, '2026-12').length, 0);
});

test('filtrarIngresos: por categoría', () => {
  const ingresos = [
    ingresoFijo('1', 100000, '2026-11-01', 'cat-ing-trabajo'),
    ingresoFijo('2', 200000, '2026-11-05', 'cat-ing-freelance'),
  ];
  assert.equal(filtrarIngresos(ingresos, null, 'cat-ing-trabajo').length, 1);
});

test('filtrarEgresos: por mes y categoría', () => {
  const egresos = [
    egresoFijo('1', 50000, '2026-11-01', 'cat-egr-alimentacion'),
    egresoFijo('2', 30000, '2026-11-05', 'cat-egr-transporte'),
    egresoFijo('3', 20000, '2026-10-01', 'cat-egr-alimentacion'),
  ];
  assert.equal(filtrarEgresos(egresos, '2026-11', 'cat-egr-alimentacion').length, 1);
  assert.equal(filtrarEgresos(egresos, '2026-11').length, 2);
});

// ---------------------------------------------------------------------------
// Presupuesto y nivel de alerta
// ---------------------------------------------------------------------------

test('porcentajePresupuesto: sin presupuesto', () => {
  assert.equal(porcentajePresupuesto(50000, null), null);
  assert.equal(porcentajePresupuesto(50000, 0), null);
});

test('porcentajePresupuesto: cálculo correcto', () => {
  assert.equal(porcentajePresupuesto(50000, 100000), 50); // 50%
  assert.equal(porcentajePresupuesto(75000, 100000), 75); // 75%
  assert.equal(porcentajePresupuesto(99900, 100000), 99); // 99.9% → 99%
  assert.equal(porcentajePresupuesto(100000, 100000), 100); // 100%
  assert.equal(porcentajePresupuesto(120000, 100000), 120); // 120%
});

test('nivelAlerta: límites exactos', () => {
  assert.equal(nivelAlerta(null).nivel, 'sin-presupuesto');
  assert.equal(nivelAlerta(74).nivel, 'normal');
  assert.equal(nivelAlerta(75).nivel, 'cerca');
  assert.equal(nivelAlerta(89).nivel, 'cerca');
  assert.equal(nivelAlerta(90).nivel, 'muy-cerca');
  assert.equal(nivelAlerta(99).nivel, 'muy-cerca');
  assert.equal(nivelAlerta(100).nivel, 'excedido');
  assert.equal(nivelAlerta(120).nivel, 'excedido');
});

test('resumenPresupuestos: categoría sin presupuesto', () => {
  const egresos = [egresoFijo('1', 50000, '2026-11-01', 'cat-egr-alimentacion')];
  const categorias = CATEGORIAS_EGRESOS_DEFAULT.map((c) => ({ ...c }));
  const presupuestos = {}; // Sin presupuestos

  const resumen = resumenPresupuestos(egresos, '2026-11', categorias, presupuestos);
  const alimentacion = resumen.find((r) => r.categoriaId === 'cat-egr-alimentacion');
  assert.equal(alimentacion.gasto, 50000);
  assert.equal(alimentacion.presupuesto, undefined);
  assert.equal(alimentacion.porcentaje, null);
  assert.equal(alimentacion.alerta.nivel, 'sin-presupuesto');
});

test('resumenPresupuestos: con presupuesto', () => {
  const egresos = [egresoFijo('1', 75000, '2026-11-01', 'cat-egr-alimentacion')];
  const categorias = CATEGORIAS_EGRESOS_DEFAULT.map((c) => ({ ...c }));
  const presupuestos = { 'cat-egr-alimentacion': 100000 };

  const resumen = resumenPresupuestos(egresos, '2026-11', categorias, presupuestos);
  const alimentacion = resumen.find((r) => r.categoriaId === 'cat-egr-alimentacion');
  assert.equal(alimentacion.gasto, 75000);
  assert.equal(alimentacion.porcentaje, 75);
  assert.equal(alimentacion.alerta.nivel, 'cerca');
  assert.equal(alimentacion.restante, 25000);
});

// ---------------------------------------------------------------------------
// Ocurrencias recurrentes
// ---------------------------------------------------------------------------

test('calcularOcurrencias: semanal', () => {
  const regla = {
    id: 'r1',
    fechaInicio: '2026-11-01',
    frecuencia: 'semanal',
    omitidas: [],
  };
  const ocurrencias = calcularOcurrencias(regla, '2026-11-22');
  assert.deepEqual(ocurrencias, [
    '2026-11-01',
    '2026-11-08',
    '2026-11-15',
    '2026-11-22',
  ]);
});

test('calcularOcurrencias: mensual día 31 febrero normal', () => {
  const regla = {
    id: 'r1',
    fechaInicio: '2026-01-31',
    frecuencia: 'mensual',
    omitidas: [],
  };
  const ocurrencias = calcularOcurrencias(regla, '2026-03-31');
  assert.deepEqual(ocurrencias, [
    '2026-01-31',
    '2026-02-28', // febrero no tiene 31
    '2026-03-31',
  ]);
});

test('calcularOcurrencias: mensual día 31 febrero bisiesto', () => {
  const regla = {
    id: 'r1',
    fechaInicio: '2024-01-31',
    frecuencia: 'mensual',
    omitidas: [],
  };
  const ocurrencias = calcularOcurrencias(regla, '2024-03-31');
  assert.deepEqual(ocurrencias, [
    '2024-01-31',
    '2024-02-29', // bisiesto
    '2024-03-31',
  ]);
});

test('calcularOcurrencias: quincenal', () => {
  const regla = {
    id: 'r1',
    fechaInicio: '2026-11-01',
    frecuencia: 'quincenal',
    omitidas: [],
  };
  const ocurrencias = calcularOcurrencias(regla, '2026-12-31');
  // Nov: 15, 30; Dic: 15, 31
  assert.ok(ocurrencias.includes('2026-11-15'));
  assert.ok(ocurrencias.includes('2026-11-30'));
  assert.ok(ocurrencias.includes('2026-12-15'));
  assert.ok(ocurrencias.includes('2026-12-31'));
});

test('calcularOcurrencias: regla que inicia en el futuro', () => {
  const regla = {
    id: 'r1',
    fechaInicio: '2026-12-01',
    frecuencia: 'mensual',
    omitidas: [],
  };
  const ocurrencias = calcularOcurrencias(regla, '2026-11-18');
  assert.equal(ocurrencias.length, 0);
});

test('calcularOcurrencias: respeta omitidas', () => {
  const regla = {
    id: 'r1',
    fechaInicio: '2026-11-01',
    frecuencia: 'mensual',
    omitidas: ['2026-11-01'],
  };
  const ocurrencias = calcularOcurrencias(regla, '2026-12-01');
  assert.ok(!ocurrencias.includes('2026-11-01'));
  assert.ok(ocurrencias.includes('2026-12-01'));
});

// ---------------------------------------------------------------------------
// generarRecurrentesPendientes
// ---------------------------------------------------------------------------

test('generarRecurrentesPendientes: genera atrasados de varios meses', () => {
  const datos = crearDatosVacios();
  datos.reglasRecurrentes = [
    crearReglaRecurrente(
      { monto: 300000, categoriaId: 'cat-ing-trabajo', nota: 'Sueldo', frecuencia: 'mensual', fechaInicio: '2026-09-01' },
      { id: 'r1', ahora: AHORA }
    ),
  ];

  const resultado = generarRecurrentesPendientes(datos, '2026-11-01');
  // Sep, Oct, Nov = 3 ingresos
  assert.equal(resultado.generados, 3);
  assert.equal(resultado.datos.ingresos.length, 3);
});

test('generarRecurrentesPendientes: idempotente', () => {
  const datos = crearDatosVacios();
  datos.reglasRecurrentes = [
    crearReglaRecurrente(
      { monto: 300000, categoriaId: 'cat-ing-trabajo', nota: 'Sueldo', frecuencia: 'mensual', fechaInicio: '2026-11-01' },
      { id: 'r1', ahora: AHORA }
    ),
  ];

  const r1 = generarRecurrentesPendientes(datos, '2026-11-18');
  assert.equal(r1.generados, 1);

  // Correr de nuevo con los datos actualizados
  const r2 = generarRecurrentesPendientes(r1.datos, '2026-11-18');
  assert.equal(r2.generados, 0); // No duplica
});

test('generarRecurrentesPendientes: respeta omitidas', () => {
  const datos = crearDatosVacios();
  datos.reglasRecurrentes = [
    crearReglaRecurrente(
      { monto: 300000, categoriaId: 'cat-ing-trabajo', nota: 'Sueldo', frecuencia: 'mensual', fechaInicio: '2026-11-01' },
      { id: 'r1', ahora: AHORA }
    ),
  ];
  datos.reglasRecurrentes[0].omitidas = ['2026-11-01'];

  const resultado = generarRecurrentesPendientes(datos, '2026-11-18');
  assert.equal(resultado.generados, 0);
});

test('generarRecurrentesPendientes: reglas inactivas no generan', () => {
  const datos = crearDatosVacios();
  datos.reglasRecurrentes = [
    crearReglaRecurrente(
      { monto: 300000, categoriaId: 'cat-ing-trabajo', nota: 'Sueldo', frecuencia: 'mensual', fechaInicio: '2026-11-01' },
      { id: 'r1', ahora: AHORA }
    ),
  ];
  datos.reglasRecurrentes[0].activa = false;

  const resultado = generarRecurrentesPendientes(datos, '2026-11-18');
  assert.equal(resultado.generados, 0);
});

// ---------------------------------------------------------------------------
// Eliminar categoría con movimientos
// ---------------------------------------------------------------------------

test('eliminarCategoria: reasigna a Otros', () => {
  const datos = crearDatosVacios();
  datos.egresos = [
    egresoFijo('1', 50000, '2026-11-01', 'cat-egr-alimentacion'),
    egresoFijo('2', 30000, '2026-11-05', 'cat-egr-transporte'),
  ];

  const resultado = eliminarCategoria(datos, 'cat-egr-alimentacion', 'egresos');
  assert.equal(resultado.movimientosContados, 1);
  assert.equal(resultado.egresos[0].categoriaId, 'cat-egr-otros');
  assert.equal(resultado.egresos[1].categoriaId, 'cat-egr-transporte');
  assert.equal(resultado.categoriasEgresos.find((c) => c.id === 'cat-egr-alimentacion'), undefined);
});

test('eliminarCategoria: no elimina Otros', () => {
  const datos = crearDatosVacios();
  assert.throws(
    () => eliminarCategoria(datos, 'cat-egr-otros', 'egresos'),
    /No se puede eliminar/
  );
});

// ---------------------------------------------------------------------------
// Ordenamiento de pendientes
// ---------------------------------------------------------------------------

test('ordenarPendientes: vencidos primero, sin fecha al final', () => {
  const pendientes = [
    crearPendiente({ titulo: 'Sin fecha' }, { id: '1', ahora: AHORA }),
    crearPendiente({ titulo: 'Futuro', fechaLimite: '2026-12-01' }, { id: '2', ahora: AHORA }),
    crearPendiente({ titulo: 'Vencido', fechaLimite: '2026-11-01' }, { id: '3', ahora: AHORA }),
    crearPendiente({ titulo: 'Completada', fechaLimite: '2026-11-01', estado: 'completada' }, { id: '4', ahora: AHORA }),
  ];
  // Forzar estado completada
  pendientes[3].estado = 'completada';

  const ordenados = ordenarPendientes(pendientes, HOY);
  assert.equal(ordenados[0].id, '3'); // Vencido
  assert.equal(ordenados[1].id, '2'); // Futuro
  assert.equal(ordenados[2].id, '1'); // Sin fecha
  assert.equal(ordenados[3].id, '4'); // Completada al final
});

// ---------------------------------------------------------------------------
// Validación de importación
// ---------------------------------------------------------------------------

test('validarRespaldo: archivo válido', () => {
  const datos = crearDatosVacios();
  datos.ingresos = [ingresoFijo('1', 100000, '2026-11-01')];
  const json = serializarRespaldo(datos);
  const resultado = validarRespaldo(json);
  assert.equal(resultado.valido, true);
});

test('validarRespaldo: JSON inválido', () => {
  const resultado = validarRespaldo('{bad json');
  assert.equal(resultado.valido, false);
});

test('validarRespaldo: sin versión', () => {
  const resultado = validarRespaldo(JSON.stringify({ ingresos: [] }));
  assert.equal(resultado.valido, false);
});

test('validarRespaldo: monto inválido', () => {
  const datos = { version: 1, ingresos: [{ monto: -100 }] };
  const resultado = validarRespaldo(JSON.stringify(datos));
  assert.equal(resultado.valido, false);
});

test('validarRespaldo: fecha inválida', () => {
  const datos = { version: 1, ingresos: [{ monto: 100, fecha: 'no-fecha' }] };
  const resultado = validarRespaldo(JSON.stringify(datos));
  assert.equal(resultado.valido, false);
});

// ---------------------------------------------------------------------------
// Fusión de importación
// ---------------------------------------------------------------------------

test('fusionarDatos: conflicto por actualizadoEn', () => {
  const actuales = crearDatosVacios();
  actuales.ingresos = [
    {
      id: '1',
      monto: 100000,
      fecha: '2026-11-01',
      categoriaId: 'cat-ing-trabajo',
      nota: 'Actual',
      creadoEn: '2026-11-01T00:00:00.000Z',
      actualizadoEn: '2026-11-10T00:00:00.000Z',
    },
  ];

  const importados = crearDatosVacios();
  importados.ingresos = [
    {
      id: '1',
      monto: 200000,
      fecha: '2026-11-01',
      categoriaId: 'cat-ing-trabajo',
      nota: 'Importado más reciente',
      creadoEn: '2026-11-01T00:00:00.000Z',
      actualizadoEn: '2026-11-15T00:00:00.000Z',
    },
    {
      id: '2',
      monto: 50000,
      fecha: '2026-11-05',
      categoriaId: 'cat-ing-freelance',
      nota: 'Nuevo',
      creadoEn: '2026-11-05T00:00:00.000Z',
      actualizadoEn: '2026-11-05T00:00:00.000Z',
    },
  ];

  const resultado = fusionarDatos(actuales, importados);
  assert.equal(resultado.datos.ingresos.length, 2);
  // El id '1' gana el importado (más reciente)
  const ingreso1 = resultado.datos.ingresos.find((i) => i.id === '1');
  assert.equal(ingreso1.nota, 'Importado más reciente');
  assert.equal(resultado.resumen.agregados, 1);
  assert.equal(resultado.resumen.actualizados, 1);
});

// ---------------------------------------------------------------------------
// Validaciones de creación
// ---------------------------------------------------------------------------

test('crearIngreso: monto <= 0', () => {
  assert.throws(
    () => crearIngreso({ monto: 0, fecha: HOY, categoriaId: 'cat-ing-trabajo' }, { ahora: AHORA, hoy: HOY }),
    /mayor a 0/
  );
  assert.throws(
    () => crearIngreso({ monto: -100, fecha: HOY, categoriaId: 'cat-ing-trabajo' }, { ahora: AHORA, hoy: HOY }),
    /mayor a 0/
  );
});

test('crearIngreso: fecha futura', () => {
  assert.throws(
    () => crearIngreso({ monto: 100000, fecha: '2026-12-01', categoriaId: 'cat-ing-trabajo' }, { ahora: AHORA, hoy: HOY }),
    /futuro/
  );
});

test('crearIngreso: categoría vacía', () => {
  assert.throws(
    () => crearIngreso({ monto: 100000, fecha: HOY, categoriaId: '' }, { ahora: AHORA, hoy: HOY }),
    /categoría/
  );
});

test('crearEgreso: mismas validaciones', () => {
  assert.throws(
    () => crearEgreso({ monto: 0, fecha: HOY, categoriaId: 'cat-egr-alimentacion' }, { ahora: AHORA, hoy: HOY }),
    /mayor a 0/
  );
  assert.throws(
    () => crearEgreso({ monto: 100000, fecha: '2026-12-01', categoriaId: 'cat-egr-alimentacion' }, { ahora: AHORA, hoy: HOY }),
    /futuro/
  );
});

test('crearPendiente: título vacío', () => {
  assert.throws(
    () => crearPendiente({ titulo: '   ' }, { ahora: AHORA }),
    /título/
  );
});

test('crearPendiente: permite fecha futura', () => {
  const p = crearPendiente({ titulo: 'Pagar', fechaLimite: '2027-01-01' }, { ahora: AHORA });
  assert.equal(p.fechaLimite, '2027-01-01');
});

// ---------------------------------------------------------------------------
// Migración
// ---------------------------------------------------------------------------

test('migrar: datos nulos crean estructura vacía', () => {
  const resultado = migrar(null);
  assert.equal(resultado.version, VERSION_ESQUEMA);
  assert.ok(Array.isArray(resultado.ingresos));
  assert.ok(Array.isArray(resultado.categoriasIngresos));
  assert.ok(Array.isArray(resultado.fondos));
});

test('migrar: completa campos faltantes', () => {
  const datos = { version: 0, ingresos: [] };
  const resultado = migrar(datos);
  assert.equal(resultado.version, VERSION_ESQUEMA);
  assert.ok(resultado.configuracion);
  assert.ok(resultado.categoriasIngresos);
  assert.ok(resultado.categoriasEgresos);
  assert.deepEqual(resultado.fondos, []);
});

// ---------------------------------------------------------------------------
// Navegación de meses
// ---------------------------------------------------------------------------

test('mesAnterior y mesSiguiente', () => {
  assert.equal(mesAnterior('2026-11'), '2026-10');
  assert.equal(mesAnterior('2026-01'), '2025-12');
  assert.equal(mesSiguiente('2026-11'), '2026-12');
  assert.equal(mesSiguiente('2026-12'), '2027-01');
});

// ---------------------------------------------------------------------------
// idOtros
// ---------------------------------------------------------------------------

test('idOtros: devuelve el ID correcto', () => {
  assert.equal(idOtros('ingresos'), 'cat-ing-otros');
  assert.equal(idOtros('egresos'), 'cat-egr-otros');
});

// ---------------------------------------------------------------------------
// proximasOcurrencias
// ---------------------------------------------------------------------------

test('proximasOcurrencias: próximos 7 días', () => {
  const reglas = [
    {
      id: 'r1',
      monto: 300000,
      categoriaId: 'cat-ing-trabajo',
      nota: 'Sueldo',
      frecuencia: 'semanal',
      fechaInicio: '2026-11-01',
      activa: true,
      omitidas: [],
    },
  ];
  const proximas = proximasOcurrencias(reglas, '2026-11-18', 7);
  // 2026-11-22 está en los próximos 7 días
  assert.ok(proximas.some((p) => p.fecha === '2026-11-22'));
});

// ---------------------------------------------------------------------------
// nombreCategoriaDuplicado
// ---------------------------------------------------------------------------

test('nombreCategoriaDuplicado: detecta duplicados', () => {
  const categorias = [
    { id: '1', nombre: 'Trabajo' },
    { id: '2', nombre: 'Freelance' },
  ];
  assert.equal(nombreCategoriaDuplicado(categorias, 'Trabajo', null), true);
  assert.equal(nombreCategoriaDuplicado(categorias, 'trabajo', null), true); // case-insensitive
  assert.equal(nombreCategoriaDuplicado(categorias, 'Nuevo', null), false);
  // Excluir ID al editar
  assert.equal(nombreCategoriaDuplicado(categorias, 'Trabajo', '1'), false);
});

// ---------------------------------------------------------------------------
// filtrarPendientes
// ---------------------------------------------------------------------------

test('filtrarPendientes: por estado', () => {
  const pendientes = [
    crearPendiente({ titulo: 'P1' }, { id: '1', ahora: AHORA }),
    crearPendiente({ titulo: 'P2' }, { id: '2', ahora: AHORA }),
  ];
  pendientes[0].estado = 'completada';

  assert.equal(filtrarPendientes(pendientes, 'pendiente').length, 1);
  assert.equal(filtrarPendientes(pendientes, 'completada').length, 1);
  assert.equal(filtrarPendientes(pendientes, 'todos').length, 2);
  assert.equal(filtrarPendientes(pendientes).length, 2);
});

// ---------------------------------------------------------------------------
// ordenarIngresos y ordenarEgresos
// ---------------------------------------------------------------------------

test('ordenarIngresos: fecha descendente', () => {
  const ingresos = [
    ingresoFijo('1', 100000, '2026-11-01'),
    ingresoFijo('2', 200000, '2026-11-15'),
    ingresoFijo('3', 50000, '2026-11-10'),
  ];
  const ordenados = ordenarIngresos(ingresos);
  assert.equal(ordenados[0].id, '2'); // 15 nov
  assert.equal(ordenados[1].id, '3'); // 10 nov
  assert.equal(ordenados[2].id, '1'); // 1 nov
});

test('ordenarEgresos: fecha descendente', () => {
  const egresos = [
    egresoFijo('1', 100000, '2026-11-01'),
    egresoFijo('2', 200000, '2026-11-15'),
  ];
  const ordenados = ordenarEgresos(egresos);
  assert.equal(ordenados[0].id, '2');
  assert.equal(ordenados[1].id, '1');
});

// ---------------------------------------------------------------------------
// gastosPorCategoria
// ---------------------------------------------------------------------------

test('gastosPorCategoria: suma por categoría', () => {
  const egresos = [
    egresoFijo('1', 50000, '2026-11-01', 'cat-egr-alimentacion'),
    egresoFijo('2', 30000, '2026-11-05', 'cat-egr-alimentacion'),
    egresoFijo('3', 20000, '2026-11-10', 'cat-egr-transporte'),
  ];
  const categorias = CATEGORIAS_EGRESOS_DEFAULT.map((c) => ({ ...c }));
  const gastos = gastosPorCategoria(egresos, '2026-11', categorias);
  assert.equal(gastos['cat-egr-alimentacion'], 80000);
  assert.equal(gastos['cat-egr-transporte'], 20000);
});

test('necesitaRespaldo: sin fecha o con 14 días', () => {
  assert.equal(necesitaRespaldo(null, new Date('2026-11-27T12:00:00Z')), true);
  assert.equal(necesitaRespaldo('2026-11-20T12:00:00Z', new Date('2026-11-27T12:00:00Z')), false);
  assert.equal(necesitaRespaldo('2026-11-01T12:00:00Z', new Date('2026-11-27T12:00:00Z')), true);
});

test('categoriasFrecuentes: ordena por uso y completa con el resto', () => {
  const cats = [
    { id: 'a', nombre: 'A' },
    { id: 'b', nombre: 'B' },
    { id: 'c', nombre: 'C' },
    { id: 'd', nombre: 'D' },
    { id: 'e', nombre: 'E' },
  ];
  const movs = [
    { categoriaId: 'c' }, { categoriaId: 'c' }, { categoriaId: 'c' },
    { categoriaId: 'a' }, { categoriaId: 'a' },
    { categoriaId: 'b' },
  ];
  assert.deepEqual(categoriasFrecuentes(movs, cats, 4).map((x) => x.id), ['c', 'a', 'b', 'd']);
  assert.deepEqual(categoriasFrecuentes([], cats, 2).map((x) => x.id), ['a', 'b']);
});

test('movimientoReciente: fecha y desempate por actualización', () => {
  const movs = [
    { id: '1', fecha: '2026-11-10', actualizadoEn: '2026-11-10T10:00:00.000Z' },
    { id: '2', fecha: '2026-11-12', actualizadoEn: '2026-11-12T09:00:00.000Z' },
    { id: '3', fecha: '2026-11-12', actualizadoEn: '2026-11-12T18:00:00.000Z' },
  ];
  assert.equal(movimientoReciente(movs).id, '3');
  assert.equal(movimientoReciente([]), null);
});

// ---------------------------------------------------------------------------
// Respaldo verificable
// ---------------------------------------------------------------------------

test('empaquetarRespaldo: sobre con huella y conteos verificables', async () => {
  const datos = crearDatosVacios();
  datos.ingresos = [ingresoFijo('1', 100000, '2026-11-01')];
  datos.egresos = [egresoFijo('2', 50000, '2026-11-02')];

  const { json, sobre } = await empaquetarRespaldo(datos, { exportadoEn: '2026-11-27T12:00:00.000Z' });
  assert.equal(sobre.formato, 'clara-respaldo');
  assert.equal(sobre.registros.total, 2);
  assert.ok(sobre.checksum.valor.length > 0);

  const r = await verificarIntegridadRespaldo(json);
  assert.equal(r.valido, true);
  assert.equal(r.verificado, true);
  assert.equal(r.datos.ingresos.length, 1);
});

test('verificarIntegridadRespaldo: detecta datos alterados', async () => {
  const datos = datosDemo();
  const { json } = await empaquetarRespaldo(datos);
  const alterado = json.replace('850000', '999999');

  const r = await verificarIntegridadRespaldo(alterado);
  assert.equal(r.valido, false);
  assert.match(r.error, /alterada|incompleta/i);
});

test('verificarIntegridadRespaldo: acepta respaldos antiguos sin firma', async () => {
  const r = await verificarIntegridadRespaldo(JSON.stringify(crearDatosVacios()));
  assert.equal(r.valido, true);
  assert.equal(r.verificado, false);
  assert.equal(r.motivo, 'sin-firma');
});

test('verificarIntegridadRespaldo: detecta conteos que no cuadran', async () => {
  const { sobre } = await empaquetarRespaldo(datosDemo());
  sobre.registros.ingresos = 99;

  const r = await verificarIntegridadRespaldo(JSON.stringify(sobre));
  assert.equal(r.valido, false);
  assert.match(r.error, /conteos/i);
});

test('calcularChecksum: FNV-1a es determinista', async () => {
  const a = await calcularChecksum('clara', 'FNV-1a');
  const b = await calcularChecksum('clara', 'FNV-1a');
  assert.deepEqual(a, b);
  assert.equal(a.algoritmo, 'FNV-1a');
  assert.notEqual((await calcularChecksum('clarita', 'FNV-1a')).valor, a.valor);
});

test('diasDesde: hoy, ayer y sin fecha', () => {
  const ahora = new Date('2026-11-27T18:00:00.000Z');
  assert.equal(diasDesde('2026-11-27T09:00:00.000Z', ahora), 0);
  assert.equal(diasDesde('2026-11-25T09:00:00.000Z', ahora), 2);
  assert.equal(diasDesde(null, ahora), null);
  assert.equal(diasDesde('no-fecha', ahora), null);
});

// ---------------------------------------------------------------------------
// Datos de ejemplo
// ---------------------------------------------------------------------------

function datosDemo() {
  return crearDatosDemo('MXN', '2026-11-18', new Date(2026, 10, 18, 12, 0, 0));
}

test('crearDatosDemo: ejemplo coherente y sin fechas futuras', () => {
  const d = datosDemo();
  assert.equal(d.ingresos.length, 1);
  assert.equal(d.egresos.length, 3);
  assert.equal(d.pendientes.length, 1);
  assert.equal(d.presupuestos['cat-egr-alimentacion'], 40000);

  for (const mov of [...d.ingresos, ...d.egresos]) {
    assert.ok(mov.fecha <= '2026-11-18');
    const cats = mov.categoriaId.startsWith('cat-ing') ? d.categoriasIngresos : d.categoriasEgresos;
    assert.ok(cats.some((c) => c.id === mov.categoriaId));
  }
  assert.ok(d.pendientes[0].fechaLimite > '2026-11-18');
});

// ---------------------------------------------------------------------------
// Cierre semanal
// ---------------------------------------------------------------------------

function datosSemana() {
  const d = crearDatosVacios();
  d.ingresos = [
    { id: 'a1', monto: 100000, fecha: '2026-11-18', categoriaId: 'cat-ing-trabajo' },
    { id: 'a2', monto: 50000, fecha: '2026-11-15', categoriaId: 'cat-ing-trabajo' },
    { id: 'p1', monto: 80000, fecha: '2026-11-10', categoriaId: 'cat-ing-trabajo' },
  ];
  d.egresos = [
    { id: 'e1', monto: 20000, fecha: '2026-11-17', categoriaId: 'cat-egr-alimentacion' },
    { id: 'e2', monto: 30000, fecha: '2026-11-13', categoriaId: 'cat-egr-transporte' },
    { id: 'e3', monto: 10000, fecha: '2026-11-09', categoriaId: 'cat-egr-servicios' },
  ];
  d.presupuestos['cat-egr-alimentacion'] = 25000;
  return d;
}

test('resumenSemanal: totales, comparación y top de categorías', () => {
  const r = resumenSemanal(datosSemana(), '2026-11-18');

  assert.equal(r.desde, '2026-11-12');
  assert.equal(r.hasta, '2026-11-18');
  assert.equal(r.desdeAnterior, '2026-11-05');
  assert.equal(r.hastaAnterior, '2026-11-11');

  assert.deepEqual(r.actual, { ingresos: 150000, egresos: 50000, balance: 100000, movimientos: 4 });
  assert.deepEqual(r.anterior, { ingresos: 80000, egresos: 10000, balance: 70000, movimientos: 2 });
  assert.deepEqual(r.diferencia, { ingresos: 70000, egresos: 40000, balance: 30000 });

  assert.deepEqual(r.topCategorias.map((c) => [c.nombre, c.total]), [
    ['Transporte', 30000],
    ['Alimentación', 20000],
  ]);
});

test('resumenSemanal: límites de la ventana y alerta de presupuesto', () => {
  const d = datosSemana();
  d.ingresos.push({ id: 'borde', monto: 1, fecha: '2026-11-12', categoriaId: 'cat-ing-trabajo' });
  d.egresos.push({ id: 'fuera', monto: 999, fecha: '2026-11-11', categoriaId: 'cat-egr-otros' });

  const r = resumenSemanal(d, '2026-11-18');
  assert.equal(r.actual.ingresos, 150001);
  assert.equal(r.actual.egresos, 50000);
  assert.equal(r.presupuestosAlerta.length, 1);
  assert.equal(r.presupuestosAlerta[0].categoriaId, 'cat-egr-alimentacion');
  assert.equal(r.presupuestosAlerta[0].porcentaje, 80);
});

test('resumenSemanal: semana vacía', () => {
  const r = resumenSemanal(crearDatosVacios(), '2026-11-18');
  assert.equal(r.vacia, true);
  assert.equal(r.actual.movimientos, 0);
  assert.deepEqual(r.topCategorias, []);
  assert.deepEqual(r.presupuestosAlerta, []);
});

// ---------------------------------------------------------------------------
// Almacenamiento
// ---------------------------------------------------------------------------

test('tamanoJson y usoAlmacenamiento', () => {
  const t = tamanoJson({ a: 1 });
  assert.equal(t.caracteres, 7);
  assert.equal(t.bytes, 7);

  const uso = usoAlmacenamiento({ a: 1 }, 100);
  assert.equal(uso.porcentaje, 7);
  assert.equal(uso.limiteBytes, 100);

  const grande = usoAlmacenamiento(crearDatosVacios(), 5 * 1024 * 1024);
  assert.ok(grande.porcentaje >= 0 && grande.porcentaje <= 100);
});

test('formatearBytes: B, KB y MB', () => {
  assert.equal(formatearBytes(512), '512 B');
  assert.equal(formatearBytes(1536), '1.5 KB');
  assert.equal(formatearBytes(10240), '10 KB');
  assert.equal(formatearBytes(1024 * 1024), '1.0 MB');
  assert.equal(formatearBytes(-1), '—');
});
