import assert from 'node:assert/strict';
import test from 'node:test';

import { crearDatosVacios, VERSION_ESQUEMA, esVersionFutura, validarDatosGuardados, contarRegistros } from '../core.js';
import {
  STORAGE_KEY,
  STORAGE_NEXT_KEY,
  STORAGE_CORRUPT_KEY,
  STORAGE_FUTURE_KEY,
  SNAPSHOT_KEY,
  cargarDe,
  guardarEn,
  crearSnapshot,
  restaurarSnapshot,
  haySnapshot,
  infoSnapshot,
} from '../storage.js';

class MemoriaStorage {
  constructor(inicial = {}) {
    this.mapa = new Map(Object.entries(inicial));
    this.fallarEn = new Set();
    this.fallarCon = null;
  }

  getItem(clave) {
    return this.mapa.has(clave) ? this.mapa.get(clave) : null;
  }

  setItem(clave, valor) {
    if (this.fallarEn.has(clave)) {
      const e = new Error('Cuota excedida');
      e.name = this.fallarCon || 'QuotaExceededError';
      throw e;
    }
    this.mapa.set(clave, String(valor));
  }

  removeItem(clave) {
    this.mapa.delete(clave);
  }
}

function datosConIngreso() {
  const datos = crearDatosVacios();
  datos.ingresos.push({
    id: 'i1',
    monto: 100000,
    fecha: '2026-11-01',
    categoriaId: 'cat-ing-trabajo',
    nota: 'Sueldo',
    reglaId: null,
    autoGenerado: false,
    creadoEn: '2026-11-01T12:00:00.000Z',
    actualizadoEn: '2026-11-01T12:00:00.000Z',
  });
  return datos;
}

test('storage: almacenamiento vacío', () => {
  const r = cargarDe(new MemoriaStorage());
  assert.equal(r.estado, 'vacio');
  assert.equal(r.datos, null);
});

test('storage: guarda y carga sin dejar la clave temporal', () => {
  const storage = new MemoriaStorage();
  const datos = datosConIngreso();

  const guardado = guardarEn(storage, datos);
  assert.equal(guardado.ok, true);
  assert.equal(storage.getItem(STORAGE_NEXT_KEY), null);

  const cargado = cargarDe(storage);
  assert.equal(cargado.estado, 'ok');
  assert.equal(cargado.datos.ingresos.length, 1);
  assert.equal(cargado.datos.ingresos[0].nota, 'Sueldo');
});

test('storage: rechaza datos inválidos y no escribe', () => {
  const storage = new MemoriaStorage();
  const invalidos = { version: 1, configuracion: {}, ingresos: [] };

  const r = guardarEn(storage, invalidos);
  assert.equal(r.ok, false);
  assert.equal(r.error, 'datos_invalidos');
  assert.equal(storage.getItem(STORAGE_KEY), null);
});

test('storage: JSON corrupto conserva copia y no abre', () => {
  const storage = new MemoriaStorage({ [STORAGE_KEY]: '{no es json' });
  const r = cargarDe(storage);

  assert.equal(r.estado, 'corrupto');
  assert.equal(r.datos, null);
  assert.equal(storage.getItem(STORAGE_CORRUPT_KEY), '{no es json');
  assert.equal(storage.getItem(STORAGE_KEY), '{no es json');
});

test('storage: estructura inválida se trata como corrupta', () => {
  const storage = new MemoriaStorage({
    [STORAGE_KEY]: JSON.stringify({ version: 1, configuracion: { moneda: 'MXN' }, ingresos: [] }),
  });
  const r = cargarDe(storage);

  assert.equal(r.estado, 'corrupto');
  assert.equal(r.datos, null);
});

test('storage: versión futura no se abre ni se degrada', () => {
  const futuro = datosConIngreso();
  futuro.version = VERSION_ESQUEMA + 1;
  const raw = JSON.stringify(futuro);
  const storage = new MemoriaStorage({ [STORAGE_KEY]: raw });

  const r = cargarDe(storage);
  assert.equal(r.estado, 'futuro');
  assert.equal(r.datos, null);
  assert.equal(storage.getItem(STORAGE_KEY), raw);
  assert.equal(storage.getItem(STORAGE_FUTURE_KEY), raw);
});

test('storage: migrar guarda copia previa con metadatos', () => {
  const viejo = datosConIngreso();
  viejo.version = 0;
  const storage = new MemoriaStorage({ [STORAGE_KEY]: JSON.stringify(viejo) });

  const r = cargarDe(storage);
  assert.equal(r.estado, 'ok');
  assert.equal(r.migrado, true);
  assert.equal(r.datos.version, VERSION_ESQUEMA);
  assert.equal(haySnapshot(storage), true);

  const info = infoSnapshot(storage);
  assert.equal(info.version, 0);
  assert.equal(info.registros, 1);
});

test('storage: si no puede guardar el snapshot, no migra', () => {
  const viejo = datosConIngreso();
  viejo.version = 0;
  const storage = new MemoriaStorage({ [STORAGE_KEY]: JSON.stringify(viejo) });
  storage.fallarEn.add(SNAPSHOT_KEY);

  const r = cargarDe(storage);
  assert.equal(r.estado, 'error');
  assert.equal(r.datos, null);
  assert.equal(JSON.parse(storage.getItem(STORAGE_KEY)).version, 0);
});

test('storage: cuota excedida no deja la clave temporal', () => {
  const storage = new MemoriaStorage();
  storage.fallarEn.add(STORAGE_NEXT_KEY);

  const r = guardarEn(storage, datosConIngreso());
  assert.equal(r.ok, false);
  assert.equal(r.error, 'cuota');
  assert.equal(storage.getItem(STORAGE_NEXT_KEY), null);
});

test('storage: restaura la copia interna', () => {
  const datos = datosConIngreso();
  const storage = new MemoriaStorage();
  assert.equal(crearSnapshot(storage, datos), true);

  // El documento vivo se corrompe.
  storage.setItem(STORAGE_KEY, '{roto');
  assert.equal(cargarDe(storage).estado, 'corrupto');

  const r = restaurarSnapshot(storage);
  assert.equal(r.ok, true);
  assert.equal(r.datos.ingresos[0].nota, 'Sueldo');
  assert.equal(cargarDe(storage).estado, 'ok');
});

test('storage: sin copia interna no hay restauración', () => {
  const r = restaurarSnapshot(new MemoriaStorage());
  assert.equal(r.ok, false);
});

test('storage: snapshot de una versión futura no se restaura', () => {
  const datos = datosConIngreso();
  datos.version = VERSION_ESQUEMA + 1;
  const storage = new MemoriaStorage();
  crearSnapshot(storage, datos);

  const r = restaurarSnapshot(storage);
  assert.equal(r.ok, false);
});

test('validarDatosGuardados: exige configuración, listas y montos enteros', () => {
  assert.equal(validarDatosGuardados(crearDatosVacios()).valido, true);
  assert.equal(validarDatosGuardados(null).valido, false);
  assert.equal(validarDatosGuardados({ version: 1.5 }).valido, false);
  assert.equal(validarDatosGuardados({ version: 1, configuracion: { moneda: 'MXN' } }).valido, false);

  const datos = crearDatosVacios();
  datos.egresos.push({ id: 'e1', monto: 10.5, fecha: '2026-11-01' });
  assert.equal(validarDatosGuardados(datos).valido, false);

  const conFechaMala = crearDatosVacios();
  conFechaMala.egresos.push({ id: 'e2', monto: 100, fecha: 'ayer' });
  assert.equal(validarDatosGuardados(conFechaMala).valido, false);
});

test('esVersionFutura y contarRegistros', () => {
  const datos = datosConIngreso();
  datos.egresos.push({ id: 'e1', monto: 100, fecha: '2026-11-01' });
  assert.equal(esVersionFutura(datos), false);
  assert.equal(esVersionFutura({ version: VERSION_ESQUEMA + 1 }), true);
  assert.deepEqual(contarRegistros(datos), { ingresos: 1, egresos: 1, pendientes: 0, reglas: 0, fondos: 0, total: 2 });
});
