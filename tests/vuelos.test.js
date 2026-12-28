import assert from 'node:assert/strict';
import test from 'node:test';

import {
  crearDatosVacios,
  crearCotizacionVuelo,
  analizarCotizacionesVuelo,
  AMBITOS_VUELO,
  VUELOS_REFERENCIA,
  migrar,
  fusionarDocumentos,
  fusionarDocumentos3,
  fusionarDatos,
  documentosIguales,
  validarDatosGuardados,
  validarRespaldo,
  empaquetarRespaldo,
  verificarIntegridadRespaldo,
  VERSION_ESQUEMA,
} from '../core.js';

const AHORA = new Date('2027-01-10T12:00:00Z');
const HOY = '2027-01-10';
const IMG = 'data:image/jpeg;base64,AAAA';

function cotizacion(id, extra = {}) {
  return {
    id,
    ambito: 'total',
    monto: 5000000,
    fecha: '2027-01-05',
    fechaViaje: 'may-jun 2028',
    aerolinea: 'Volaris + ZIPAIR',
    nota: '',
    imagen: '',
    creadoEn: '2027-01-05T10:00:00.000Z',
    actualizadoEn: '2027-01-05T10:00:00.000Z',
    ...extra,
  };
}

// ---------------------------------------------------------------------------
// Referencias y creación
// ---------------------------------------------------------------------------

test('VUELOS_REFERENCIA y AMBITOS_VUELO: montos de referencia coherentes', () => {
  assert.equal(VUELOS_REFERENCIA.items.length, 2);
  const suma = VUELOS_REFERENCIA.items.reduce((total, it) => total + it.monto, 0);
  assert.equal(suma, 4976000); // $12,391 + $37,369
  assert.equal(VUELOS_REFERENCIA.total, suma);
  assert.equal(VUELOS_REFERENCIA.items[0].monto, 1239100);
  assert.equal(VUELOS_REFERENCIA.items[1].monto, 3736900);
  assert.match(VUELOS_REFERENCIA.capturadoEn, /^\d{4}-\d{2}-\d{2}$/);
  for (const item of VUELOS_REFERENCIA.items) {
    assert.match(item.imagenArchivo, /^vuelos\/.+\.png$/);
  }

  const refs = Object.fromEntries(AMBITOS_VUELO.map((a) => [a.id, a.montoReferencia]));
  assert.deepEqual(refs, { total: 4976000, 'gdl-lax': 1239100, 'lax-nrt': 3736900 });
});

test('crearCotizacionVuelo: campos, imagen opcional y validaciones', () => {
  const c = crearCotizacionVuelo({
    ambito: 'lax-nrt',
    monto: 3500000,
    fecha: '2027-01-08',
    fechaViaje: '  may-jun 2028  ',
    aerolinea: '  ZIPAIR  ',
    nota: '  incluye maleta  ',
    imagen: IMG,
  }, { id: 'c1', ahora: AHORA, hoy: HOY });

  assert.equal(c.id, 'c1');
  assert.equal(c.ambito, 'lax-nrt');
  assert.equal(c.monto, 3500000);
  assert.equal(c.fecha, '2027-01-08');
  assert.equal(c.fechaViaje, 'may-jun 2028');
  assert.equal(c.aerolinea, 'ZIPAIR');
  assert.equal(c.nota, 'incluye maleta');
  assert.equal(c.imagen, IMG);
  assert.equal(c.creadoEn, AHORA.toISOString());
  assert.equal(c.actualizadoEn, AHORA.toISOString());

  // Sin imagen y con ámbito por defecto.
  const minima = crearCotizacionVuelo({ monto: 100000, fecha: HOY }, { ahora: AHORA, hoy: HOY });
  assert.equal(minima.ambito, 'total');
  assert.equal(minima.imagen, '');
  assert.equal(minima.fechaViaje, '');
  assert.ok(minima.id);

  assert.throws(() => crearCotizacionVuelo({ ambito: 'otro', monto: 100, fecha: HOY }, { ahora: AHORA, hoy: HOY }), /tipo/i);
  assert.throws(() => crearCotizacionVuelo({ monto: 0, fecha: HOY }, { ahora: AHORA, hoy: HOY }), /monto/i);
  assert.throws(() => crearCotizacionVuelo({ monto: 10.5, fecha: HOY }, { ahora: AHORA, hoy: HOY }), /monto/i);
  assert.throws(() => crearCotizacionVuelo({ monto: 999999999999, fecha: HOY }, { ahora: AHORA, hoy: HOY }), /máximo/i);
  assert.throws(() => crearCotizacionVuelo({ monto: 100 }, { ahora: AHORA, hoy: HOY }), /fecha/i);
  assert.throws(() => crearCotizacionVuelo({ monto: 100, fecha: 'enero' }, { ahora: AHORA, hoy: HOY }), /fecha/i);
  assert.throws(() => crearCotizacionVuelo({ monto: 100, fecha: '2027-01-11' }, { ahora: AHORA, hoy: HOY }), /futuro/i);
  assert.throws(() => crearCotizacionVuelo({ monto: 100, fecha: HOY, imagen: 'https://ejemplo.com/x.png' }, { ahora: AHORA, hoy: HOY }), /imagen/i);
  assert.throws(() => crearCotizacionVuelo({ monto: 100, fecha: HOY, imagen: 'javascript:alert(1)' }, { ahora: AHORA, hoy: HOY }), /imagen/i);
});

// ---------------------------------------------------------------------------
// Comparación contra la referencia y contra la cotización anterior
// ---------------------------------------------------------------------------

test('analizarCotizacionesVuelo: ordena, compara contra la referencia y contra la anterior del mismo ámbito', () => {
  const lista = [
    cotizacion('q4', { monto: 4500000, fecha: '2027-01-05', creadoEn: '2027-01-05T11:00:00.000Z', actualizadoEn: '2027-01-05T11:00:00.000Z' }),
    cotizacion('q3', { ambito: 'gdl-lax', monto: 1200000, fecha: '2027-01-06' }),
    cotizacion('q1', { monto: 5200000, fecha: '2026-12-28' }),
    cotizacion('q2', { monto: 4500000, fecha: '2027-01-05', creadoEn: '2027-01-05T10:00:00.000Z', actualizadoEn: '2027-01-05T10:00:00.000Z' }),
  ];

  const r = analizarCotizacionesVuelo(lista);
  assert.deepEqual(r.map((c) => c.id), ['q1', 'q2', 'q4', 'q3']);

  // q1: primera cotización total, sube contra la referencia ($49,760).
  assert.equal(r[0].referenciaMonto, 4976000);
  assert.equal(r[0].diffReferencia, 224000);
  assert.equal(r[0].porcentajeReferencia, 4.5);
  assert.equal(r[0].direccionReferencia, 'sube');
  assert.equal(r[0].anteriorId, null);
  assert.equal(r[0].diffAnterior, null);
  assert.equal(r[0].direccionAnterior, null);

  // q2: baja contra la referencia y también contra q1.
  assert.equal(r[1].diffReferencia, -476000);
  assert.equal(r[1].porcentajeReferencia, -9.6);
  assert.equal(r[1].direccionReferencia, 'baja');
  assert.equal(r[1].anteriorId, 'q1');
  assert.equal(r[1].anteriorMonto, 5200000);
  assert.equal(r[1].diffAnterior, -700000);
  assert.equal(r[1].porcentajeAnterior, -13.5);
  assert.equal(r[1].direccionAnterior, 'baja');

  // q4: mismo precio que q2 (igual contra la anterior y contra la referencia).
  assert.equal(r[2].anteriorId, 'q2');
  assert.equal(r[2].diffAnterior, 0);
  assert.equal(r[2].direccionAnterior, 'igual');
  assert.equal(r[2].direccionReferencia, 'baja');

  // q3: otro ámbito (GDL-LAX), se compara contra su propia referencia y sin anterior.
  assert.equal(r[3].referenciaMonto, 1239100);
  assert.equal(r[3].diffReferencia, -39100);
  assert.equal(r[3].porcentajeReferencia, -3.2);
  assert.equal(r[3].direccionReferencia, 'baja');
  assert.equal(r[3].anteriorId, null);
  assert.equal(r[3].diffAnterior, null);

  assert.deepEqual(analizarCotizacionesVuelo([]), []);
  assert.deepEqual(analizarCotizacionesVuelo(null), []);
});

// ---------------------------------------------------------------------------
// Migración, fusión y respaldo
// ---------------------------------------------------------------------------

test('migrar v4 → v5: agrega cotizacionesVuelo sin perder datos', () => {
  const v4 = crearDatosVacios();
  v4.version = 4;
  delete v4.cotizacionesVuelo;
  v4.medidas = [{ id: 'm1', fecha: '2027-01-01', persona: 'el', pesoGr: 100000, cinturaCm: 110 }];

  const m = migrar(v4);
  assert.equal(m.version, VERSION_ESQUEMA);
  assert.equal(m.version, 5);
  assert.deepEqual(m.cotizacionesVuelo, []);
  assert.equal(m.medidas.length, 1);

  const conCot = { ...m, cotizacionesVuelo: [cotizacion('c1')] };
  const m2 = migrar(conCot);
  assert.equal(m2.cotizacionesVuelo.length, 1);
  assert.equal(m2.cotizacionesVuelo[0].id, 'c1');
});

test('fusionarDocumentos y fusionarDocumentos3: unen cotizaciones, respetan tombstones y conservan conflictos', () => {
  const base = crearDatosVacios();
  base.cotizacionesVuelo = [cotizacion('c1', { monto: 5000000, actualizadoEn: '2027-01-05T10:00:00.000Z' })];

  // Dos vías: unión por id y tombstone.
  const local = JSON.parse(JSON.stringify(base));
  local.cotizacionesVuelo.push(cotizacion('c2', { monto: 4800000 }));
  const remoto = JSON.parse(JSON.stringify(base));
  remoto.cotizacionesVuelo = [cotizacion('c1', { monto: 5100000, actualizadoEn: '2027-01-06T10:00:00.000Z' })];
  remoto.cotizacionesVuelo.push(cotizacion('c3', { ambito: 'gdl-lax', monto: 1200000 }));

  const m = fusionarDocumentos(local, remoto);
  assert.deepEqual(m.cotizacionesVuelo.map((c) => c.id), ['c1', 'c2', 'c3']);
  assert.equal(m.cotizacionesVuelo.find((c) => c.id === 'c1').monto, 5100000);

  // Tres vías: ambos editan c1 → se conservan ambas versiones y converge.
  const l3 = JSON.parse(JSON.stringify(base));
  l3.cotizacionesVuelo[0].monto = 5200000;
  l3.cotizacionesVuelo[0].actualizadoEn = '2027-01-07T10:00:00.000Z';
  const r3 = JSON.parse(JSON.stringify(base));
  r3.cotizacionesVuelo[0].monto = 5300000;
  r3.cotizacionesVuelo[0].actualizadoEn = '2027-01-07T10:05:00.000Z';

  const mA = fusionarDocumentos3(l3, r3, base);
  const mB = fusionarDocumentos3(r3, l3, base);
  assert.equal(documentosIguales(mA, mB), true);
  assert.equal(mA.cotizacionesVuelo.length, 2);
  const original = mA.cotizacionesVuelo.find((c) => c.id === 'c1');
  const copia = mA.cotizacionesVuelo.find((c) => String(c.id).startsWith('c1-conflicto-'));
  assert.equal(original.monto, 5300000);
  assert.equal(copia.conflicto, true);
  assert.equal(copia.monto, 5200000);

  // Tombstone de cotización: borrar c2 mientras el otro no lo tocó.
  const l4 = JSON.parse(JSON.stringify(base));
  l4.cotizacionesVuelo = [];
  l4.eliminados = [{ tipo: 'cotizacionVuelo', id: 'c1', eliminadoEn: '2027-01-08T00:00:00.000Z' }];
  const r4 = JSON.parse(JSON.stringify(base));
  const m4 = fusionarDocumentos3(l4, r4, base);
  assert.equal(m4.cotizacionesVuelo.length, 0);
});

test('fusionarDatos: fusiona cotizaciones de vuelo al importar', () => {
  const actuales = crearDatosVacios();
  actuales.cotizacionesVuelo = [cotizacion('c1', { monto: 5000000 })];
  const importados = crearDatosVacios();
  importados.cotizacionesVuelo = [
    cotizacion('c1', { monto: 5200000, actualizadoEn: '2027-01-06T10:00:00.000Z' }),
    cotizacion('c2', { monto: 4700000 }),
  ];
  const r = fusionarDatos(actuales, importados);
  assert.deepEqual(r.datos.cotizacionesVuelo.map((c) => c.id), ['c1', 'c2']);
  assert.equal(r.datos.cotizacionesVuelo.find((c) => c.id === 'c1').monto, 5200000);
});

test('validarDatosGuardados, validarRespaldo y respaldo verifican cotizaciones de vuelo', async () => {
  const datos = crearDatosVacios();
  datos.cotizacionesVuelo = [cotizacion('c1', { imagen: IMG })];

  assert.equal(validarDatosGuardados(datos).valido, true);
  assert.equal(validarRespaldo(JSON.stringify(datos)).valido, true);

  const paquete = await empaquetarRespaldo(datos, { exportadoEn: '2027-01-10T12:00:00.000Z' });
  const verificado = await verificarIntegridadRespaldo(paquete.json);
  assert.equal(verificado.valido, true);
  assert.equal(verificado.verificado, true);
  assert.equal(verificado.datos.cotizacionesVuelo.length, 1);
  assert.equal(verificado.datos.cotizacionesVuelo[0].imagen, IMG);

  // Documentos viejos sin el campo siguen siendo válidos.
  const v4 = crearDatosVacios();
  v4.version = 4;
  delete v4.cotizacionesVuelo;
  assert.equal(validarDatosGuardados(v4).valido, true);
  assert.equal(validarRespaldo(JSON.stringify(v4)).valido, true);

  // Cotizaciones mal formadas se rechazan.
  const invalidas = [
    { ...cotizacion('x'), ambito: 'otro' },
    { ...cotizacion('x'), monto: 0 },
    { ...cotizacion('x'), monto: 10.5 },
    { ...cotizacion('x'), fecha: 'enero' },
    { ...cotizacion('x'), imagen: 'https://ejemplo.com/x.png' },
    { ...cotizacion('x'), imagen: 123 },
  ];
  for (const mala of invalidas) {
    const d = JSON.parse(JSON.stringify(datos));
    d.cotizacionesVuelo = [mala];
    assert.equal(validarDatosGuardados(d).valido, false);
    assert.equal(validarRespaldo(JSON.stringify(d)).valido, false);
  }

  const noLista = JSON.parse(JSON.stringify(datos));
  noLista.cotizacionesVuelo = 'no es lista';
  assert.equal(validarDatosGuardados(noLista).valido, false);
  assert.equal(validarRespaldo(JSON.stringify(noLista)).valido, false);
});
