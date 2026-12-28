import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  verificarIntegridadRespaldo,
  validarDatosGuardados,
  calcularFondos,
  contarRegistros,
  generarCSV,
  resumenPlan,
  resumenViaje,
  metaAhorroDelMes,
} from '../core.js';

const aqui = dirname(fileURLToPath(import.meta.url));
const rutaSemilla = join(aqui, '..', 'semilla', 'plan-2027.json');

test('semilla Plan 2027: respaldo íntegro, presupuestos y fondo coherentes', async () => {
  const texto = await readFile(rutaSemilla, 'utf8');
  const r = await verificarIntegridadRespaldo(texto);
  assert.equal(r.valido, true);
  assert.equal(r.verificado, true);

  const d = r.datos;
  assert.equal(d.version, 5);
  assert.equal(validarDatosGuardados(d).valido, true);
  assert.equal(d.ingresos.length, 0);
  assert.equal(d.egresos.length, 0);
  assert.deepEqual(d.fondoMovimientos, []);
  assert.deepEqual(d.cotizacionesVuelo, []);

  // Presupuestos: suman exactamente el ingreso conjunto del plan ($36,967).
  const total = Object.values(d.presupuestos).reduce((a, b) => a + b, 0);
  assert.equal(total, 3696700);

  // Todas las categorías presupuestadas existen.
  const idsEgresos = new Set(d.categoriasEgresos.map((c) => c.id));
  for (const [catId, monto] of Object.entries(d.presupuestos)) {
    assert.ok(idsEgresos.has(catId), `Categoría presupuestada inexistente: ${catId}`);
    assert.ok(Number.isInteger(monto) && monto > 0);
  }

  // Todas las reglas apuntan a una categoría existente y tienen tipo/persona.
  const idsIngresos = new Set(d.categoriasIngresos.map((c) => c.id));
  assert.equal(d.reglasRecurrentes.length, 10);
  for (const regla of d.reglasRecurrentes) {
    assert.ok(['ingreso', 'egreso'].includes(regla.tipo));
    assert.ok(['comun', 'el', 'ella'].includes(regla.persona));
    const cats = regla.tipo === 'egreso' ? idsEgresos : idsIngresos;
    assert.ok(cats.has(regla.categoriaId), `Categoría inexistente en regla: ${regla.categoriaId}`);
    assert.equal(regla.activa, true);
    assert.equal(regla.frecuencia, 'mensual');
  }

  // Fondos: Fondo Japón ($8,000 iniciales, meta $123,000, 2028-05-15) y
  // Emergencias coche ($500 iniciales, meta $10,000, alimentado con $500/mes).
  assert.equal(d.fondos.length, 2);
  const [fondo, fondoCoche] = calcularFondos(d, '2026-12-28');
  assert.equal(fondo.nombre, 'Fondo Japón');
  assert.equal(fondo.actual, 800000);
  assert.equal(fondo.objetivo, 12300000);
  assert.equal(fondo.fechaObjetivo, '2028-05-15');
  assert.equal(fondo.mesesRestantes, 17);
  assert.equal(fondo.sugeridoMensual, 676471);

  assert.equal(fondoCoche.nombre, 'Emergencias coche');
  assert.equal(fondoCoche.categoriaId, 'cat-egr-mantenimiento-auto');
  assert.equal(fondoCoche.saldoInicial, 50000);
  assert.equal(fondoCoche.objetivo, 1000000);
  assert.equal(fondoCoche.actual, 50000);
  assert.equal(fondoCoche.nota, 'para cualquier urgencia del coche');
  assert.equal(d.presupuestos['cat-egr-mantenimiento-auto'], 50000);
  assert.equal(d.categoriasEgresos.find((c) => c.id === 'cat-egr-mantenimiento-auto').nombre, 'Emergencias coche');
  const reglaCoche = d.reglasRecurrentes.find((r) => r.id === 'regla-emergencias-coche');
  assert.ok(reglaCoche);
  assert.equal(reglaCoche.monto, 50000);
  assert.equal(reglaCoche.categoriaId, 'cat-egr-mantenimiento-auto');
  assert.equal(reglaCoche.frecuencia, 'mensual');
  assert.equal(reglaCoche.activa, true);
  assert.equal(d.reglasRecurrentes.some((r) => r.id === 'regla-mantenimiento-auto'), false);

  // Plan 2027 ligado al Fondo Japón: enero $4,000; feb-mar $6,000; abril+ $7,000.
  assert.ok(d.plan);
  assert.equal(d.plan.fondoId, 'fondo-japon');
  assert.equal(metaAhorroDelMes(d.plan, '2026-12'), null);
  assert.equal(metaAhorroDelMes(d.plan, '2027-01'), 400000);
  assert.equal(metaAhorroDelMes(d.plan, '2027-03'), 600000);
  assert.equal(metaAhorroDelMes(d.plan, '2027-04'), 700000);
  assert.equal(metaAhorroDelMes(d.plan, '2028-05'), 700000);
  const rp = resumenPlan(d, '2027-01', '2026-12-28');
  assert.equal(rp.metaAhorro, 400000);
  assert.equal(rp.ahorroMes, 0);
  assert.equal(rp.porcentajeAhorro, 0);
  assert.equal(rp.fondo.id, 'fondo-japon');

  // Checklist del viaje: 18 items, 4 ya hechos.
  assert.equal(d.viaje.length, 18);
  assert.equal(d.viaje.filter((v) => v.hecho).length, 4);
  assert.equal(resumenViaje(d.viaje).porcentaje, 22);

  // Categoría para reflejar los retiros de fondos como ingreso.
  assert.equal(d.categoriasIngresos.find((c) => c.id === 'cat-ing-retiro-fondos').nombre, 'Retiro de fondos');

  // Nombres visibles de la pareja (los ids internos se conservan).
  assert.equal(d.categoriasIngresos.find((c) => c.id === 'cat-ing-sueldo-el').nombre, 'Sueldo Dani 🐥');
  assert.equal(d.categoriasIngresos.find((c) => c.id === 'cat-ing-consultorio-ella').nombre, 'Consultorio Pris ❤️');
  assert.equal(d.reglasRecurrentes.find((r) => r.id === 'regla-sueldo-el').nota, 'Sueldo Dani 🐥');
  assert.ok(d.viaje.some((v) => v.texto === 'Practicar caminatas de 8-10 km (Dani y Pris)'));
  assert.ok(d.viaje.some((v) => v.texto === 'Guardar $8,500 de colchón por vacaciones sin goce de Pris'));

  // Seis pendientes con las compuertas del plan.
  assert.equal(d.pendientes.length, 6);
  assert.ok(d.pendientes.some((p) => p.fechaLimite === '2027-03-31'));
  assert.ok(d.pendientes.some((p) => p.fechaLimite === '2027-09-30'));
  assert.ok(d.pendientes.some((p) => p.fechaLimite === '2027-10-15'));

  // La app no muestra el respaldo personal de $50,000 (ni en la nota del fondo ni en pendientes).
  assert.equal(/respaldo/i.test(JSON.stringify(d)), false);
  assert.equal(d.fondos[0].nota, 'Meta de ahorro conjunto. Cada egreso en «Ahorro Japón» suma aquí.');

  // El CSV de la semilla vacía es solo el encabezado.
  assert.equal(generarCSV(d), 'Fecha,Tipo,Categoría,Monto,Persona,Nota\r\n');

  // Conteos del respaldo
  const conteo = contarRegistros(d);
  assert.equal(conteo.fondos, 2);
  assert.equal(conteo.reglas, 10);
  assert.equal(conteo.pendientes, 6);
});
