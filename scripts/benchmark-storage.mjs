// Benchmark de almacenamiento de Clara.
// Genera historiales realistas y mide tamaÃ±o, guardado, carga y respaldo.
// Uso: node scripts/benchmark-storage.mjs

import {
  crearDatosVacios,
  crearIngreso,
  crearEgreso,
  crearPendiente,
  sumarDias,
  hoyLocal,
  tamanoJson,
  empaquetarRespaldo,
  LIMITE_LOCALSTORAGE_BYTES,
} from '../core.js';

const HOY = hoyLocal();
const CATEGORIAS_EGRESO = [
  'cat-egr-alimentacion',
  'cat-egr-transporte',
  'cat-egr-servicios',
  'cat-egr-hogar',
  'cat-egr-entretenimiento',
];

function generarHistorial(anios) {
  const datos = crearDatosVacios();
  const dias = anios * 365;

  for (let i = dias - 1; i >= 0; i--) {
    const fecha = sumarDias(HOY, -i);

    // Tres gastos diarios tÃ­picos.
    for (let j = 0; j < 3; j++) {
      datos.egresos.push(crearEgreso({
        monto: 5000 + ((i * 7 + j * 13) % 90000),
        fecha,
        categoriaId: CATEGORIAS_EGRESO[(i + j) % CATEGORIAS_EGRESO.length],
        nota: `Gasto ${j + 1}`,
      }));
    }

    // Dos ingresos al mes, aproximadamente.
    if (i % 15 === 0) {
      datos.ingresos.push(crearIngreso({
        monto: 850000,
        fecha,
        categoriaId: 'cat-ing-trabajo',
        nota: 'Pago',
      }));
    }

    // Un pendiente por semana.
    if (i % 7 === 0) {
      datos.pendientes.push(crearPendiente({
        titulo: `Pendiente ${i}`,
        fechaLimite: sumarDias(fecha, 3),
        nota: '',
      }));
    }
  }

  for (const id of CATEGORIAS_EGRESO) datos.presupuestos[id] = 500000;
  return datos;
}

function medirTiempo(fn, repeticiones = 20) {
  const inicio = performance.now();
  for (let i = 0; i < repeticiones; i++) fn();
  return (performance.now() - inicio) / repeticiones;
}

async function medir(anios) {
  const datos = generarHistorial(anios);
  const registros = datos.ingresos.length + datos.egresos.length + datos.pendientes.length;

  const compacto = tamanoJson(datos);
  const tiempoGuardar = medirTiempo(() => JSON.stringify(datos));
  const tiempoCargar = medirTiempo(() => JSON.parse(JSON.stringify(datos)));

  const inicioRespaldo = performance.now();
  const { json } = await empaquetarRespaldo(datos);
  const tiempoRespaldo = performance.now() - inicioRespaldo;

  return {
    anios,
    registros,
    caracteres: compacto.caracteres,
    bytes: compacto.bytes,
    porcentaje: ((compacto.caracteres * 100) / LIMITE_LOCALSTORAGE_BYTES).toFixed(1),
    respaldoBytes: json.length,
    tiempoGuardar: tiempoGuardar.toFixed(2),
    tiempoCargar: tiempoCargar.toFixed(2),
    tiempoRespaldo: tiempoRespaldo.toFixed(1),
  };
}

const resultados = [];
for (const anios of [1, 5, 10, 20]) {
  resultados.push(await medir(anios));
}

console.log('| Años | Registros | localStorage (caracteres) | % de 5 MB | Respaldo (bytes) | Guardar (ms) | Cargar (ms) | Respaldo con huella (ms) |');
console.log('|---:|---:|---:|---:|---:|---:|---:|---:|');
for (const r of resultados) {
  console.log(`| ${r.anios} | ${r.registros.toLocaleString('es-MX')} | ${r.caracteres.toLocaleString('es-MX')} | ${r.porcentaje} % | ${r.respaldoBytes.toLocaleString('es-MX')} | ${r.tiempoGuardar} | ${r.tiempoCargar} | ${r.tiempoRespaldo} |`);
}
