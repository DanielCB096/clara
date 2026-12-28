import assert from 'node:assert/strict';
import test from 'node:test';

import {
  crearDatosVacios,
  crearPlan,
  metaAhorroDelMes,
  resumenPlan,
  crearFondo,
  crearMedida,
  calcularProgresoMedidas,
  crearItemViaje,
  resumenViaje,
  fusionarDocumentos,
  fusionarDocumentos3,
  jsonCanonico,
  documentosIguales,
  migrar,
  VERSION_ESQUEMA,
} from '../core.js';

const AHORA = new Date('2027-01-10T12:00:00Z');

// ---------------------------------------------------------------------------
// Plan 2027
// ---------------------------------------------------------------------------

test('crearPlan: valida, ordena metas y calcula metaAhorroDelMes', () => {
  const plan = crearPlan({
    nombre: 'Plan 2027',
    fondoId: 'fondo-japon',
    metas: [
      { desde: '2027-04-01', monto: 700000 },
      { desde: '2027-01-01', monto: 400000 },
      { desde: '2027-02-01', monto: 600000 },
    ],
  }, { id: 'plan-2027', ahora: AHORA });

  assert.equal(plan.id, 'plan-2027');
  assert.deepEqual(plan.metas.map((m) => m.desde), ['2027-01-01', '2027-02-01', '2027-04-01']);
  assert.equal(metaAhorroDelMes(plan, '2026-12'), null);
  assert.equal(metaAhorroDelMes(plan, '2027-01'), 400000);
  assert.equal(metaAhorroDelMes(plan, '2027-02'), 600000);
  assert.equal(metaAhorroDelMes(plan, '2027-03'), 600000);
  assert.equal(metaAhorroDelMes(plan, '2027-04'), 700000);
  assert.equal(metaAhorroDelMes(plan, '2028-05'), 700000);

  assert.throws(() => crearPlan({ nombre: '', metas: [{ desde: '2027-01-01', monto: 1 }] }), /nombre/i);
  assert.throws(() => crearPlan({ nombre: 'X', metas: [] }), /al menos una meta/i);
  assert.throws(() => crearPlan({ nombre: 'X', metas: [{ desde: 'enero', monto: 1 }] }), /meta/i);
});

test('resumenPlan: ahorro del mes en la categoría del fondo y avance', () => {
  const datos = crearDatosVacios();
  datos.fondos = [crearFondo({
    nombre: 'Fondo Japón',
    categoriaId: 'cat-egr-ahorro',
    saldoInicial: 800000,
    objetivo: 12300000,
    fechaObjetivo: '2028-05-15',
  }, { id: 'fondo-japon', ahora: AHORA })];
  datos.plan = crearPlan({
    nombre: 'Plan 2027',
    fondoId: 'fondo-japon',
    metas: [
      { desde: '2027-01-01', monto: 400000 },
      { desde: '2027-02-01', monto: 600000 },
    ],
  }, { id: 'plan-2027', ahora: AHORA });

  datos.egresos = [
    { id: 'e1', monto: 300000, fecha: '2027-01-05', categoriaId: 'cat-egr-ahorro', persona: 'comun' },
    { id: 'e2', monto: 150000, fecha: '2027-01-20', categoriaId: 'cat-egr-ahorro', persona: 'comun' },
    { id: 'e3', monto: 999999, fecha: '2027-01-21', categoriaId: 'cat-egr-otros', persona: 'comun' },
  ];

  const enero = resumenPlan(datos, '2027-01', '2027-01-31');
  assert.equal(enero.metaAhorro, 400000);
  assert.equal(enero.ahorroMes, 450000);
  assert.equal(enero.porcentajeAhorro, 100);
  assert.equal(enero.completoMes, true);
  assert.equal(enero.fondo.actual, 1250000);
  assert.equal(enero.fondo.faltante, 11050000);

  datos.egresos.push({ id: 'e4', monto: 500000, fecha: '2027-02-01', categoriaId: 'cat-egr-ahorro', persona: 'comun' });
  const febrero = resumenPlan(datos, '2027-02', '2027-02-28');
  assert.equal(febrero.metaAhorro, 600000);
  assert.equal(febrero.ahorroMes, 500000);
  assert.equal(febrero.porcentajeAhorro, 83);
  assert.equal(febrero.completoMes, false);

  assert.equal(resumenPlan(datos, '2027-01', '2027-01-31').fondo.id, 'fondo-japon');
  assert.equal(resumenPlan(crearDatosVacios(), '2027-01'), null);
});

// ---------------------------------------------------------------------------
// Salud: peso y medidas
// ---------------------------------------------------------------------------

test('crearMedida: valida y guarda peso/cintura', () => {
  const m = crearMedida(
    { fecha: '2027-01-10', persona: 'el', pesoGr: 105000, cinturaCm: 112.5, nota: 'Inicio' },
    { ahora: AHORA, hoy: '2027-01-10' }
  );
  assert.equal(m.persona, 'el');
  assert.equal(m.pesoGr, 105000);
  assert.equal(m.cinturaCm, 112.5);
  assert.equal(m.nota, 'Inicio');

  // Solo cintura es válido; persona desconocida cae en 'el'
  const m2 = crearMedida({ fecha: '2027-01-10', persona: 'x', cinturaCm: 80 }, { ahora: AHORA, hoy: '2027-01-10' });
  assert.equal(m2.persona, 'el');
  assert.equal(m2.pesoGr, null);
  assert.equal(m2.cinturaCm, 80);

  assert.throws(() => crearMedida({ fecha: '2027-01-10' }, { ahora: AHORA, hoy: '2027-01-10' }), /al menos peso o cintura/i);
  assert.throws(() => crearMedida({ fecha: '2027-01-11', pesoGr: 100000 }, { ahora: AHORA, hoy: '2027-01-10' }), /futuro/i);
  assert.throws(() => crearMedida({ fecha: '2027-01-10', pesoGr: -1 }, { ahora: AHORA, hoy: '2027-01-10' }), /peso/i);
  assert.throws(() => crearMedida({ fecha: '2027-01-10', cinturaCm: 500 }, { ahora: AHORA, hoy: '2027-01-10' }), /cintura/i);
});

test('calcularProgresoMedidas: primero, último y cambio por persona', () => {
  const medidas = [
    { id: 'm1', fecha: '2027-03-01', persona: 'el', pesoGr: 101000, cinturaCm: 108 },
    { id: 'm2', fecha: '2027-01-01', persona: 'el', pesoGr: 105000, cinturaCm: 112 },
    { id: 'm3', fecha: '2027-02-01', persona: 'el', pesoGr: 103000, cinturaCm: null },
    { id: 'm4', fecha: '2027-02-01', persona: 'ella', pesoGr: 60000, cinturaCm: 72 },
  ];

  const el = calcularProgresoMedidas(medidas, 'el');
  assert.equal(el.registros, 3);
  assert.equal(el.pesoInicialGr, 105000);
  assert.equal(el.pesoActualGr, 101000);
  assert.equal(el.cambioPesoGr, -4000);
  assert.equal(el.cinturaInicialCm, 112);
  assert.equal(el.cinturaActualCm, 108);
  assert.equal(el.cambioCinturaCm, -4);

  const ella = calcularProgresoMedidas(medidas, 'ella');
  assert.equal(ella.registros, 1);
  assert.equal(ella.cambioPesoGr, 0);

  const vacio = calcularProgresoMedidas([], 'el');
  assert.equal(vacio.registros, 0);
  assert.equal(vacio.pesoActualGr, null);
  assert.equal(vacio.cambioPesoGr, null);
});

// ---------------------------------------------------------------------------
// Checklist del viaje
// ---------------------------------------------------------------------------

test('crearItemViaje y resumenViaje', () => {
  const item = crearItemViaje({ texto: '  Pasaporte vigente  ' }, { id: 'v1', ahora: AHORA });
  assert.equal(item.texto, 'Pasaporte vigente');
  assert.equal(item.hecho, false);
  assert.equal(item.id, 'v1');
  assert.throws(() => crearItemViaje({ texto: '   ' }), /escribe/i);

  const r = resumenViaje([{ hecho: true }, { hecho: false }, { hecho: true }, { hecho: false }]);
  assert.deepEqual(r, { total: 4, hechos: 2, porcentaje: 50 });
  assert.deepEqual(resumenViaje([]), { total: 0, hechos: 0, porcentaje: 0 });
});

// ---------------------------------------------------------------------------
// Fusión para la nube (fusionarDocumentos)
// ---------------------------------------------------------------------------

test('fusionarDocumentos: une arreglos, gana el más reciente y aplica tombstones', () => {
  const local = crearDatosVacios();
  const remoto = crearDatosVacios();

  // Ingresos: cada lado aporta uno distinto y uno compartido con edición más nueva en remoto
  local.ingresos = [
    { id: 'i1', monto: 1000, fecha: '2027-01-01', categoriaId: 'cat-ing-otros', persona: 'el', actualizadoEn: '2027-01-01T10:00:00Z' },
    { id: 'i2', monto: 2000, fecha: '2027-01-02', categoriaId: 'cat-ing-otros', persona: 'comun', actualizadoEn: '2027-01-02T10:00:00Z' },
  ];
  remoto.ingresos = [
    { id: 'i1', monto: 1500, fecha: '2027-01-01', categoriaId: 'cat-ing-otros', persona: 'el', actualizadoEn: '2027-01-03T10:00:00Z' },
    { id: 'i3', monto: 3000, fecha: '2027-01-03', categoriaId: 'cat-ing-otros', persona: 'ella', actualizadoEn: '2027-01-03T11:00:00Z' },
  ];
  // Egreso borrado en remoto después de su última edición local
  local.egresos = [
    { id: 'e1', monto: 500, fecha: '2027-01-04', categoriaId: 'cat-egr-otros', persona: 'comun', actualizadoEn: '2027-01-04T10:00:00Z' },
    { id: 'e2', monto: 700, fecha: '2027-01-05', categoriaId: 'cat-egr-otros', persona: 'comun', actualizadoEn: '2027-01-05T10:00:00Z' },
  ];
  remoto.eliminados = [{ tipo: 'egreso', id: 'e1', eliminadoEn: '2027-01-06T10:00:00Z' }];

  // Presupuestos: remoto más reciente
  local.presupuestos = { 'cat-egr-otros': 100000 };
  local.presupuestosActualizadoEn = '2027-01-01T00:00:00Z';
  remoto.presupuestos = { 'cat-egr-otros': 200000 };
  remoto.presupuestosActualizadoEn = '2027-01-05T00:00:00Z';

  // Configuración: local más reciente
  local.configuracion.actualizadoEn = '2027-01-07T00:00:00Z';
  local.configuracion.tema = 'oscuro';
  remoto.configuracion.actualizadoEn = '2027-01-01T00:00:00Z';

  // Plan: remoto más reciente
  local.plan = { nombre: 'Viejo', metas: [{ desde: '2027-01-01', monto: 100 }], actualizadoEn: '2027-01-01T00:00:00Z' };
  remoto.plan = { nombre: 'Nuevo', metas: [{ desde: '2027-01-01', monto: 400000 }], actualizadoEn: '2027-01-06T00:00:00Z' };

  // Medidas y viaje: unión
  local.medidas = [{ id: 'm1', fecha: '2027-01-01', persona: 'el', pesoGr: 105000, actualizadoEn: '2027-01-01T00:00:00Z' }];
  remoto.medidas = [{ id: 'm2', fecha: '2027-01-02', persona: 'el', pesoGr: 104000, actualizadoEn: '2027-01-02T00:00:00Z' }];
  local.viaje = [{ id: 'v1', texto: 'Pasaporte', hecho: false, actualizadoEn: '2027-01-01T00:00:00Z' }];
  remoto.viaje = [{ id: 'v1', texto: 'Pasaporte', hecho: true, actualizadoEn: '2027-01-03T00:00:00Z' }];

  const m = fusionarDocumentos(local, remoto);
  assert.equal(m.version, VERSION_ESQUEMA);

  const ingresos = Object.fromEntries(m.ingresos.map((i) => [i.id, i]));
  assert.equal(m.ingresos.length, 3);
  assert.equal(ingresos.i1.monto, 1500); // remoto más reciente
  assert.equal(ingresos.i2.monto, 2000);
  assert.equal(ingresos.i3.monto, 3000);

  assert.deepEqual(m.egresos.map((e) => e.id), ['e2']); // e1 borrado por tombstone
  assert.equal(m.eliminados.length, 1);

  assert.equal(m.presupuestos['cat-egr-otros'], 200000);
  assert.equal(m.configuracion.tema, 'oscuro');
  assert.equal(m.plan.nombre, 'Nuevo');
  assert.deepEqual(m.medidas.map((x) => x.id).sort(), ['m1', 'm2']);
  assert.equal(m.viaje.find((v) => v.id === 'v1').hecho, true);
});

test('fusionarDocumentos: una edición posterior al tombstone sobrevive', () => {
  const local = crearDatosVacios();
  const remoto = crearDatosVacios();
  local.eliminados = [{ tipo: 'fondos', id: 'f1', eliminadoEn: '2027-01-05T00:00:00Z' }];
  remoto.fondos = [{ id: 'f1', nombre: 'Fondo', categoriaId: 'c', saldoInicial: 0, objetivo: 100, actualizadoEn: '2027-01-06T00:00:00Z' }];
  // Nota: el tipo correcto es 'fondo'
  local.eliminados = [{ tipo: 'fondo', id: 'f1', eliminadoEn: '2027-01-05T00:00:00Z' }];

  const m = fusionarDocumentos(local, remoto);
  assert.equal(m.fondos.length, 1); // editado después de la fecha del borrado
});

test('fusionarDocumentos: reemplazo total más reciente gana sin resucitar datos', () => {
  const viejo = crearDatosVacios();
  viejo.ingresos = [{ id: 'i-viejo', monto: 100, fecha: '2027-01-01', categoriaId: 'cat-ing-otros', actualizadoEn: '2027-01-01T00:00:00Z' }];
  const nuevo = crearDatosVacios();
  nuevo.pendientes = [{ id: 'p-nuevo', titulo: 'Nuevo', estado: 'pendiente', actualizadoEn: '2027-01-01T00:00:00Z' }];
  nuevo.reemplazadoEn = '2027-02-01T12:00:00Z';

  const m = fusionarDocumentos(viejo, nuevo);
  assert.equal(m.ingresos.length, 0);
  assert.equal(m.pendientes.length, 1);
  assert.equal(m.reemplazadoEn, '2027-02-01T12:00:00Z');

  // Si el reemplazo está en el local, gana el local
  const m2 = fusionarDocumentos(nuevo, viejo);
  assert.equal(m2.pendientes.length, 1);
  assert.equal(m2.ingresos.length, 0);
});

// ---------------------------------------------------------------------------
// Fusión de tres vías (base = última copia sincronizada)
// ---------------------------------------------------------------------------

function egreso(id, monto, actualizadoEn) {
  return { id, monto, fecha: '2027-01-05', categoriaId: 'cat-egr-otros', persona: 'comun', nota: '', actualizadoEn };
}

test('fusionarDocumentos3: solo un lado cambió → gana ese lado', () => {
  const base = crearDatosVacios();
  base.egresos = [egreso('e1', 1000, '2027-01-05T10:00:00Z'), egreso('e2', 2000, '2027-01-05T10:00:00Z')];

  const local = JSON.parse(JSON.stringify(base));
  local.egresos[0].monto = 1500;
  local.egresos[0].actualizadoEn = '2027-01-06T10:00:00Z';

  const remoto = JSON.parse(JSON.stringify(base));
  remoto.egresos[1].monto = 2500;
  remoto.egresos[1].actualizadoEn = '2027-01-06T11:00:00Z';

  const m = fusionarDocumentos3(local, remoto, base);
  const porId = Object.fromEntries(m.egresos.map((e) => [e.id, e]));
  assert.equal(porId.e1.monto, 1500);
  assert.equal(porId.e2.monto, 2500);
  assert.equal(m.egresos.some((e) => e.conflicto), false);
});

test('fusionarDocumentos3: ambos editan el mismo registro → se conservan ambos y converge', () => {
  const base = crearDatosVacios();
  base.egresos = [egreso('e1', 1000, '2027-01-05T10:00:00Z')];

  const local = JSON.parse(JSON.stringify(base));
  local.egresos[0].monto = 1500;
  local.egresos[0].nota = 'editado en teléfono A';
  local.egresos[0].actualizadoEn = '2027-01-06T10:00:00Z';

  const remoto = JSON.parse(JSON.stringify(base));
  remoto.egresos[0].monto = 1800;
  remoto.egresos[0].nota = 'editado en teléfono B';
  remoto.egresos[0].actualizadoEn = '2027-01-06T10:05:00Z';

  const mA = fusionarDocumentos3(local, remoto, base);
  const mB = fusionarDocumentos3(remoto, local, base);
  assert.deepEqual(mA.egresos, mB.egresos); // mismo resultado en ambos teléfonos

  assert.equal(mA.egresos.length, 2);
  const original = mA.egresos.find((e) => e.id === 'e1');
  const copia = mA.egresos.find((e) => e.id !== 'e1');
  assert.equal(original.monto, 1800); // gana el sello más reciente
  assert.ok(copia.id.startsWith('e1-conflicto-'));
  assert.equal(copia.conflicto, true);
  assert.equal(copia.conflictoDe, 'e1');
  assert.equal(copia.monto, 1500);

  // Al sincronizar de nuevo con el resultado como base ya no hay conflictos nuevos
  const otraVez = fusionarDocumentos3(mA, mB, mA);
  assert.deepEqual(otraVez.egresos, mA.egresos);
});

test('fusionarDocumentos3: edición contra borrado simultáneos conserva la edición marcada', () => {
  const base = crearDatosVacios();
  base.egresos = [egreso('e1', 1000, '2027-01-05T10:00:00Z')];

  const local = JSON.parse(JSON.stringify(base)); // borra e1
  local.egresos = [];
  local.eliminados = [{ tipo: 'egreso', id: 'e1', eliminadoEn: '2027-01-06T10:00:00Z' }];

  const remoto = JSON.parse(JSON.stringify(base)); // edita e1
  remoto.egresos[0].monto = 1200;
  remoto.egresos[0].actualizadoEn = '2027-01-06T10:02:00Z';

  const mA = fusionarDocumentos3(local, remoto, base);
  const mB = fusionarDocumentos3(remoto, local, base);
  assert.deepEqual(mA.egresos, mB.egresos);
  assert.equal(mA.egresos.length, 1);
  assert.equal(mA.egresos[0].id, 'e1');
  assert.equal(mA.egresos[0].monto, 1200);
  assert.equal(mA.egresos[0].conflicto, true);
  assert.equal(mA.eliminados.length, 1);
});

test('fusionarDocumentos3: borrado de un lado y sin cambios en el otro se respeta', () => {
  const base = crearDatosVacios();
  base.egresos = [egreso('e1', 1000, '2027-01-05T10:00:00Z'), egreso('e2', 2000, '2027-01-05T10:00:00Z')];

  const local = JSON.parse(JSON.stringify(base));
  local.egresos = local.egresos.filter((e) => e.id !== 'e1');
  local.eliminados = [{ tipo: 'egreso', id: 'e1', eliminadoEn: '2027-01-06T10:00:00Z' }];
  const remoto = JSON.parse(JSON.stringify(base));

  const mA = fusionarDocumentos3(local, remoto, base);
  const mB = fusionarDocumentos3(remoto, local, base);
  assert.deepEqual(mA.egresos.map((e) => e.id), ['e2']);
  assert.deepEqual(mB.egresos.map((e) => e.id), ['e2']);
});

test('fusionarDocumentos3: sin base cae al merge de dos vías', () => {
  const local = crearDatosVacios();
  local.egresos = [egreso('e1', 1000, '2027-01-06T10:00:00Z')];
  const remoto = crearDatosVacios();
  remoto.egresos = [egreso('e1', 900, '2027-01-05T10:00:00Z'), egreso('e2', 500, '2027-01-05T10:00:00Z')];
  const m = fusionarDocumentos3(local, remoto, null);
  assert.equal(m.egresos.length, 2);
  assert.equal(m.egresos.find((e) => e.id === 'e1').monto, 1000);
});

function reordenarLlaves(valor) {
  if (Array.isArray(valor)) return valor.map(reordenarLlaves);
  if (valor && typeof valor === 'object') {
    const out = {};
    for (const k of Object.keys(valor).reverse()) out[k] = reordenarLlaves(valor[k]);
    return out;
  }
  return valor;
}

test('jsonCanonico y documentosIguales ignoran el orden de las llaves', () => {
  const a = { b: 1, a: { y: 2, x: [{ d: 4, c: 3 }] } };
  const b = { a: { x: [{ c: 3, d: 4 }], y: 2 }, b: 1 };
  assert.equal(jsonCanonico(a), jsonCanonico(b));
  assert.equal(documentosIguales(a, b), true);
  assert.equal(documentosIguales(a, { ...b, b: 2 }), false);
});

test('fusionarDocumentos3: llaves reordenadas por jsonb no cuentan como cambio ni conflicto', () => {
  const base = crearDatosVacios();
  base.egresos = [egreso('e1', 1000, '2027-01-05T10:00:00Z')];
  const local = JSON.parse(JSON.stringify(base));
  local.egresos[0].monto = 1500;
  local.egresos[0].actualizadoEn = '2027-01-06T10:00:00Z';
  // El mismo documento tal como vuelve de Postgres: llaves en otro orden.
  const remoto = reordenarLlaves(JSON.parse(JSON.stringify(base)));
  const m = fusionarDocumentos3(local, remoto, base);
  assert.equal(m.egresos.length, 1);
  assert.equal(m.egresos[0].monto, 1500);
  assert.equal(m.egresos[0].conflicto, undefined);
  assert.equal(documentosIguales(fusionarDocumentos3(remoto, local, base), m), true);
});

test('fusionarDocumentos3: el id de la copia de conflicto no depende del orden de llaves (sin duplicados al converger)', () => {
  const base = crearDatosVacios();
  base.egresos = [egreso('e1', 1000, '2027-01-05T10:00:00Z')];
  const localA = JSON.parse(JSON.stringify(base));
  localA.egresos[0].monto = 1500;
  localA.egresos[0].actualizadoEn = '2027-01-06T10:00:00Z';
  const localB = JSON.parse(JSON.stringify(base));
  localB.egresos[0].monto = 1800;
  localB.egresos[0].actualizadoEn = '2027-01-06T10:05:00Z';

  // B recibe la edición de A tal como la devuelve jsonb (llaves reordenadas).
  const docB = fusionarDocumentos3(localB, reordenarLlaves(localA), base);
  // A recibe el documento fusionado que subió B.
  const docA = fusionarDocumentos3(localA, docB, base);

  const copiaB = docB.egresos.find((e) => e.conflicto);
  const copiaA = docA.egresos.find((e) => e.conflicto);
  assert.ok(copiaB && copiaA);
  assert.equal(copiaA.id, copiaB.id);
  assert.equal(docA.egresos.length, 2);
  assert.equal(docB.egresos.length, 2);
  assert.equal(documentosIguales(docA, docB), true);

  // Al re-sincronizar con el resultado como base no se duplica la copia.
  const otra = fusionarDocumentos3(docA, docB, docA);
  assert.equal(otra.egresos.length, 2);
  assert.equal(otra.egresos.filter((e) => e.conflicto).length, 1);
});

test('fusionarDocumentos3: una edición local hecha mientras se subía no se pierde (base = foto inicial)', () => {
  const alInicio = crearDatosVacios();
  const subido = JSON.parse(JSON.stringify(alInicio));
  subido.egresos = [egreso('e-remoto', 2000, '2027-01-06T10:00:00Z')];
  // Mientras la red respondía, la persona capturó otro gasto en este teléfono.
  const localActual = JSON.parse(JSON.stringify(alInicio));
  localActual.egresos = [egreso('e-local', 1500, '2027-01-06T10:00:05Z')];

  const fusionLocal = fusionarDocumentos3(localActual, subido, alInicio);
  assert.deepEqual(fusionLocal.egresos.map((e) => e.id).sort(), ['e-local', 'e-remoto']);

  // La siguiente pasada sube el gasto local sin duplicar el remoto.
  const siguiente = fusionarDocumentos3(fusionLocal, subido, subido);
  assert.deepEqual(siguiente.egresos.map((e) => e.id).sort(), ['e-local', 'e-remoto']);
  assert.equal(documentosIguales(fusionLocal, siguiente), true);
});

test('migrar v2 → v3: agrega plan, medidas, viaje y eliminados sin perder datos', () => {
  const v2 = crearDatosVacios();
  delete v2.plan; delete v2.medidas; delete v2.viaje; delete v2.eliminados;
  delete v2.presupuestosActualizadoEn; delete v2.reemplazadoEn;
  v2.version = 2;
  v2.fondos = [{ id: 'f1', nombre: 'Fondo', categoriaId: 'cat-egr-ahorro', saldoInicial: 0, objetivo: 100 }];
  const m = migrar(v2);
  assert.equal(m.version, VERSION_ESQUEMA);
  assert.equal(m.plan, null);
  assert.deepEqual(m.medidas, []);
  assert.deepEqual(m.viaje, []);
  assert.deepEqual(m.eliminados, []);
  assert.equal(m.fondos.length, 1);
});
