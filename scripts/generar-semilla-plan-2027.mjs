// ============================================================================
// Genera la semilla «Plan 2027» para Clara (edición pareja)
// ============================================================================
// Uso: node scripts/generar-semilla-plan-2027.mjs
// Escribe semilla/plan-2027.json (respaldo verificable listo para importar).
// No incluye movimientos: solo categorías, presupuestos, reglas recurrentes,
// dos fondos (Fondo Japón y Emergencias coche) y los pendientes (compuertas del plan).
// ============================================================================

import { writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  crearDatosVacios,
  crearFondo,
  crearReglaRecurrente,
  crearPendiente,
  crearPlan,
  crearItemViaje,
  validarDatosGuardados,
  empaquetarRespaldo,
  verificarIntegridadRespaldo,
  contarRegistros,
  calcularFondos,
  resumenPlan,
} from '../core.js';

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, '..');
const AHORA = new Date('2026-12-28T18:00:00.000Z');

// ---------------------------------------------------------------------------
// 1. Categorías
// ---------------------------------------------------------------------------

const datos = crearDatosVacios('MXN');

datos.categoriasIngresos = [
  { id: 'cat-ing-sueldo-el', nombre: 'Sueldo Dani 🐥', color: '#2e7d32', sistema: false },
  { id: 'cat-ing-consultorio-ella', nombre: 'Consultorio Pris ❤️', color: '#1565c0', sistema: false },
  { id: 'cat-ing-ptu', nombre: 'PTU', color: '#6a1b9a', sistema: false },
  { id: 'cat-ing-retiro-fondos', nombre: 'Retiro de fondos', color: '#607d8b', sistema: true },
  { id: 'cat-ing-otros', nombre: 'Otros', color: '#757575', sistema: true },
];

datos.categoriasEgresos = [
  { id: 'cat-egr-renta', nombre: 'Renta casa', color: '#c62828', sistema: false },
  { id: 'cat-egr-consultorio', nombre: 'Consultorio', color: '#ad1457', sistema: false },
  { id: 'cat-egr-luz', nombre: 'Luz', color: '#f9a825', sistema: false },
  { id: 'cat-egr-internet', nombre: 'Internet', color: '#0277bd', sistema: false },
  { id: 'cat-egr-celular', nombre: 'Celular', color: '#00838f', sistema: false },
  { id: 'cat-egr-seguro-auto', nombre: 'Seguro coche', color: '#4527a0', sistema: false },
  { id: 'cat-egr-gasolina', nombre: 'Gasolina', color: '#5d4037', sistema: false },
  { id: 'cat-egr-mantenimiento-auto', nombre: 'Emergencias coche', color: '#6d4c41', sistema: false },
  { id: 'cat-egr-suscripciones', nombre: 'Suscripciones', color: '#d84315', sistema: false },
  { id: 'cat-egr-super', nombre: 'Despensa / súper', color: '#2e7d32', sistema: false },
  { id: 'cat-egr-tianguis', nombre: 'Tianguis / frutería', color: '#558b2f', sistema: false },
  { id: 'cat-egr-comer-fuera', nombre: 'Comer fuera / delivery', color: '#ef6c00', sistema: false },
  { id: 'cat-egr-hogar', nombre: 'Hogar y aseo', color: '#00897b', sistema: false },
  { id: 'cat-egr-salud', nombre: 'Salud', color: '#43a047', sistema: false },
  { id: 'cat-egr-ropa', nombre: 'Ropa', color: '#8e24aa', sistema: false },
  { id: 'cat-egr-ocio', nombre: 'Ocio y regalos', color: '#fb8c00', sistema: false },
  { id: 'cat-egr-anuales', nombre: 'Anuales e imprevistos', color: '#546e7a', sistema: false },
  { id: 'cat-egr-imprevistos', nombre: 'Imprevistos', color: '#78909c', sistema: false },
  { id: 'cat-egr-ahorro-japon', nombre: 'Ahorro Japón', color: '#1565c0', sistema: false },
  { id: 'cat-egr-otros', nombre: 'Otros', color: '#757575', sistema: true },
];

// ---------------------------------------------------------------------------
// 2. Presupuestos mensuales (en centavos) — plan desde abril 2027
//    Total = $36,967/mes (ingreso conjunto promedio)
// ---------------------------------------------------------------------------

datos.presupuestos = {
  'cat-egr-renta': 1120000,              // $11,200
  'cat-egr-consultorio': 350000,          // $3,500
  'cat-egr-luz': 10000,                   // $100 (bimestral $200)
  'cat-egr-internet': 55000,              // $550
  'cat-egr-celular': 15000,               // $150
  'cat-egr-seguro-auto': 55000,           // $550
  'cat-egr-gasolina': 120000,             // $1,200
  'cat-egr-mantenimiento-auto': 50000,    // $500 Emergencias coche (fondo)
  'cat-egr-suscripciones': 13000,         // $130 (una sola plataforma activa)
  'cat-egr-super': 530000,                // $5,300
  'cat-egr-tianguis': 170000,             // $1,700  → despensa total $7,000
  'cat-egr-comer-fuera': 80000,           // $800
  'cat-egr-hogar': 80000,                 // $800
  'cat-egr-salud': 50000,                 // $500
  'cat-egr-ropa': 70000,                  // $700
  'cat-egr-ocio': 80000,                  // $800   → otros total $3,500
  'cat-egr-anuales': 78700,               // $787
  'cat-egr-imprevistos': 70000,           // $700
  'cat-egr-ahorro-japon': 700000,         // $7,000 (meta desde abril 2027)
};

// ---------------------------------------------------------------------------
// 3. Reglas recurrentes: sueldo de Dani + gastos fijos mensuales
// ---------------------------------------------------------------------------

function regla(input, id) {
  datos.reglasRecurrentes.push(crearReglaRecurrente(input, { id, ahora: AHORA }));
}

regla({
  monto: 1830000, categoriaId: 'cat-ing-sueldo-el', nota: 'Sueldo Dani 🐥',
  frecuencia: 'mensual', fechaInicio: '2027-01-01', tipo: 'ingreso', persona: 'el',
}, 'regla-sueldo-el');

const fijos = [
  ['regla-renta', 'cat-egr-renta', 1120000, 'Renta casa', 'comun'],
  ['regla-consultorio', 'cat-egr-consultorio', 350000, 'Consultorio', 'ella'],
  ['regla-luz', 'cat-egr-luz', 10000, 'Luz (promedio mensual)', 'comun'],
  ['regla-internet', 'cat-egr-internet', 55000, 'Internet', 'comun'],
  ['regla-celular', 'cat-egr-celular', 15000, 'Celular', 'comun'],
  ['regla-seguro-auto', 'cat-egr-seguro-auto', 55000, 'Seguro coche', 'comun'],
  ['regla-gasolina', 'cat-egr-gasolina', 120000, 'Gasolina', 'comun'],
  ['regla-emergencias-coche', 'cat-egr-mantenimiento-auto', 50000, 'Emergencias coche', 'comun'],
  ['regla-suscripciones', 'cat-egr-suscripciones', 13000, 'Suscripciones (una sola activa)', 'comun'],
];

for (const [id, categoriaId, monto, nota, persona] of fijos) {
  regla({
    monto, categoriaId, nota, frecuencia: 'mensual', fechaInicio: '2027-01-01',
    tipo: 'egreso', persona,
  }, id);
}

// ---------------------------------------------------------------------------
// 4. Fondo Japón (los egresos en «Ahorro Japón» lo alimentan solos)
// ---------------------------------------------------------------------------

datos.fondos.push(crearFondo({
  nombre: 'Fondo Japón',
  categoriaId: 'cat-egr-ahorro-japon',
  saldoInicial: 800000,        // $8,000 que ya están en la cuenta
  objetivo: 12300000,          // $123,000 de ahorro conjunto al viaje
  fechaObjetivo: '2028-05-15',
  nota: 'Meta de ahorro conjunto. Cada egreso en «Ahorro Japón» suma aquí.',
}, { id: 'fondo-japon', ahora: AHORA }));

// Fondo para emergencias del coche: $500 iniciales, meta $10,000; lo alimenta
// la regla mensual de $500 en «Emergencias coche» (antes Mantenimiento coche).
datos.fondos.push(crearFondo({
  nombre: 'Emergencias coche',
  categoriaId: 'cat-egr-mantenimiento-auto',
  saldoInicial: 50000,
  objetivo: 1000000,
  fechaObjetivo: '',
  nota: 'para cualquier urgencia del coche',
}, { id: 'fondo-emergencias-coche', ahora: AHORA }));

// ---------------------------------------------------------------------------
// 4b. Plan 2027: meta de ahorro mensual (4/6/6/7) ligada al Fondo Japón
// ---------------------------------------------------------------------------

datos.plan = crearPlan({
  nombre: 'Plan 2027',
  fondoId: 'fondo-japon',
  metas: [
    { desde: '2027-01-01', monto: 400000 },  // enero: $4,000
    { desde: '2027-02-01', monto: 600000 },  // febrero-marzo: $6,000
    { desde: '2027-04-01', monto: 700000 },  // desde abril: $7,000
  ],
}, { id: 'plan-2027', ahora: AHORA });

// ---------------------------------------------------------------------------
// 4c. Checklist del viaje (se marca solo; se puede ampliar desde la app)
// ---------------------------------------------------------------------------

const checklist = [
  ['Pasaportes vigentes (mínimo 6 meses después del viaje)', true],
  ['Visas de EE. UU. vigentes (si el vuelo hace escala en EE. UU.)', true],
  ['Cuenta Japón creada y transferencia automática programada', true],
  ['Presupuesto del viaje aprobado (techo $158,000 / base $131,500)', true],
  ['Auditar gastos de enero y ajustar topes', false],
  ['Compuerta 1 (31-mar-2027): revisar ahorro y decidir seguir o ajustar', false],
  ['Fijar días del viaje (30-sep-2027): 9-10 base o 12', false],
  ['Comprar vuelos may-jun 2028 (≤$34,000 pp; el fondo los cubre)', false],
  ['Reservar hoteles con cancelación gratuita (feb-abr 2028)', false],
  ['Contratar seguro de viaje (gastos médicos + cancelación) antes de pagar vuelos', false],
  ['Comprar eSIM o Pocket WiFi', false],
  ['Revisar requisitos JESTA (prevista para 2028) y vigencia de pasaportes', false],
  ['Llevar tarjeta sin comisión por tipo de cambio y avisar al banco', false],
  ['Practicar caminatas de 8-10 km (Dani y Pris)', false],
  ['Probar zapatos de caminata nuevos antes del viaje', false],
  ['Armar lista de equipaje ligero (maletas Volaris con Invex)', false],
  ['Dejar cubiertos los pagos fijos durante el viaje', false],
  ['Guardar $8,500 de colchón por vacaciones sin goce de Pris', false],
];

checklist.forEach(([texto, hecho], i) => {
  datos.viaje.push(crearItemViaje(
    { texto, hecho },
    { id: `viaje-${String(i + 1).padStart(2, '0')}`, ahora: AHORA }
  ));
});

// ---------------------------------------------------------------------------
// 5. Pendientes: compuertas y recordatorios del plan
// ---------------------------------------------------------------------------

const pendientes = [
  ['pend-chequeo', 'Chequeo médico y análisis de sangre', '2027-01-15', 'Presión, glucosa, HbA1c, lípidos, hígado, riñón, TSH, ácido úrico.'],
  ['pend-auditoria', 'Corte de la auditoría de enero', '2027-02-07', 'Total por categoría, top 3 de fugas y presupuesto definitivo (despensa $1,750/sem; comer fuera ≤$800/mes).'],
  ['pend-compuerta-1', 'Compuerta 1: revisar ahorro ene-mar', '2027-03-31', 'Fondo ≥$24,000; depósitos ene-mar ≥$16,000; feb-mar ≥$6,000/mes. Decidir seguir o ajustar (sin comprar vuelos).'],
  ['pend-dias', 'Fijar días del viaje (9-10 base; 12 si aplica)', '2027-09-30', '12 días solo si el promedio de ahorro abr-sep-2027 es ≥$8,000/mes.'],
  ['pend-vuelos', 'Comprar vuelos may-jun 2028 (después del 7-may)', '2027-10-15', 'Solo si tarifa ≤$34,000 pp y el fondo los cubre por completo. Evitar Golden Week (29 abr-7 may 2028).'],
  ['pend-viaje', 'Fondo Japón completo y viaje', '2028-05-01', 'Meta ≈$123,000 de ahorro para el viaje (9-10 días; hasta 12 si se cumple la meta).'],
];

for (const [id, titulo, fechaLimite, nota] of pendientes) {
  datos.pendientes.push(crearPendiente({ titulo, fechaLimite, nota }, { id, ahora: AHORA }));
}

// ---------------------------------------------------------------------------
// 6. Validar y empaquetar
// ---------------------------------------------------------------------------

const validacion = validarDatosGuardados(datos);
if (!validacion.valido) {
  console.error('Semilla inválida:', validacion.error);
  process.exit(1);
}

const { json, sobre } = await empaquetarRespaldo(datos, { exportadoEn: AHORA.toISOString() });
const verificacion = await verificarIntegridadRespaldo(json);
if (!verificacion.valido) {
  console.error('La verificación del respaldo falló:', verificacion.error);
  process.exit(1);
}

const salida = join(raiz, 'semilla', 'plan-2027.json');
await mkdir(dirname(salida), { recursive: true });
await writeFile(salida, json, 'utf8');

const totalPresupuesto = Object.values(datos.presupuestos).reduce((a, b) => a + b, 0);
const [fondo] = calcularFondos(datos, '2026-12-28');
console.log('Semilla generada:', salida);
console.log('Registros:', contarRegistros(datos));
console.log('Presupuesto mensual total:', (totalPresupuesto / 100).toFixed(2), 'MXN');
console.log('Fondo Japón inicial:', (fondo.actual / 100).toFixed(2), 'de', (fondo.objetivo / 100).toFixed(2), '· faltan', (fondo.faltante / 100).toFixed(2), '· sugerido', (fondo.sugeridoMensual / 100).toFixed(2), '/mes durante', fondo.mesesRestantes, 'meses');
const rpEne = resumenPlan(datos, '2027-01', '2026-12-28');
const rpAbr = resumenPlan(datos, '2027-04', '2026-12-28');
console.log('Plan 2027 · meta enero:', (rpEne.metaAhorro / 100).toFixed(2), '· meta abril:', (rpAbr.metaAhorro / 100).toFixed(2));
console.log('Checklist del viaje:', datos.viaje.length, 'items ·', datos.viaje.filter((v) => v.hecho).length, 'hechos');
console.log('Respaldo verificado:', verificacion.verificado, '· conteos:', JSON.stringify(sobre.registros));
