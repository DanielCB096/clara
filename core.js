// ============================================================================
// Clara — Lógica pura de finanzas personales
// ============================================================================
// Funciones puras sin dependencias de DOM ni localStorage.
// Todas reciben "hoy" como parámetro para ser probables.
// ============================================================================

// ---------------------------------------------------------------------------
// Helpers de ID y timestamps
// ---------------------------------------------------------------------------

export function createId() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  // Fallback para Node.js sin crypto.randomUUID
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function nowISO() {
  return new Date().toISOString();
}

// ---------------------------------------------------------------------------
// Dinero (sección 4 de DECISIONES.md)
// ---------------------------------------------------------------------------

const MAX_CENTAVOS = 99_999_999_999; // 999,999,999.99 = 99,999,999,999 centavos

/**
 * Convierte un texto de monto a centavos (entero).
 * Acepta: "850.5", "850,50", "1,250.75", "1000".
 * Rechaza: vacío, texto, cero, negativos.
 */
export function aCentavos(texto) {
  if (typeof texto !== 'string') return null;
  const limpio = texto.trim();
  if (!limpio) return null;

  // Detectar separador decimal: si hay coma y punto, el último es decimal.
  // Si solo hay coma y hay dígitos después, es decimal latinoamericano.
  // Si solo hay punto, es decimal anglosajón.
  let sinSeparadoresMiles = limpio;
  const ultimaComa = limpio.lastIndexOf(',');
  const ultimoPunto = limpio.lastIndexOf('.');

  if (ultimaComa > -1 && ultimoPunto > -1) {
    // Ambos presentes: el último es decimal
    if (ultimaComa > ultimoPunto) {
      // Coma es decimal: "1.250,50"
      sinSeparadoresMiles = limpio.replace(/\./g, '').replace(',', '.');
    } else {
      // Punto es decimal: "1,250.75"
      sinSeparadoresMiles = limpio.replace(/,/g, '');
    }
  } else if (ultimaComa > -1) {
    // Solo coma: si hay exactamente 1-3 dígitos después, es decimal
    const parteDespues = limpio.slice(ultimaComa + 1);
    if (parteDespues.length >= 1 && parteDespues.length <= 2) {
      sinSeparadoresMiles = limpio.replace(',', '.');
    } else {
      // Coma como separador de miles: "1,000"
      sinSeparadoresMiles = limpio.replace(/,/g, '');
    }
  }
  // Solo punto: ya es formato estándar

  const numero = parseFloat(sinSeparadoresMiles);
  if (Number.isNaN(numero)) return null;
  if (numero <= 0) return null;

  const centavos = Math.round(numero * 100);
  if (centavos > MAX_CENTAVOS) return null;

  return centavos;
}

/**
 * Formatea centavos a string legible con la moneda configurada.
 */
export function formatearMonto(centavos, moneda = 'MXN', locale = 'es-MX') {
  const valor = centavos / 100;
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: moneda,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(valor);
}

// ---------------------------------------------------------------------------
// Fechas (sección 5 de DECISIONES.md)
// ---------------------------------------------------------------------------

/**
 * Devuelve la fecha local como YYYY-MM-DD.
 * NO usa toISOString() para evitar el problema de zona horaria.
 */
export function hoyLocal(ahora = new Date()) {
  const year = ahora.getFullYear();
  const month = String(ahora.getMonth() + 1).padStart(2, '0');
  const day = String(ahora.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Devuelve YYYY-MM a partir de una fecha YYYY-MM-DD.
 */
export function mesDe(fecha) {
  return fecha.slice(0, 7);
}

/**
 * Suma días a una fecha YYYY-MM-DD y devuelve YYYY-MM-DD.
 */
export function sumarDias(fecha, dias) {
  const [year, month, day] = fecha.split('-').map(Number);
  const d = new Date(year, month - 1, day);
  d.setDate(d.getDate() + dias);
  return hoyLocal(d);
}

/**
 * Último día de un mes YYYY-MM como YYYY-MM-DD.
 */
export function ultimoDiaDelMes(yearMonth) {
  const [year, month] = yearMonth.split('-').map(Number);
  // Día 0 del mes siguiente = último día del mes actual
  const d = new Date(year, month, 0);
  return hoyLocal(d);
}

/**
 * Compara dos fechas YYYY-MM-DD.
 * Retorna -1, 0, 1.
 */
export function compararFechas(a, b) {
  if (!a && !b) return 0;
  if (!a) return -1;
  if (!b) return 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Formatea una fecha YYYY-MM-DD a texto legible local.
 * Ejemplo: "18 nov 2026"
 */
export function formatearFecha(fecha) {
  if (!fecha) return '';
  const [year, month, day] = fecha.split('-').map(Number);
  const d = new Date(year, month - 1, day);
  return d.toLocaleDateString('es', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

// ---------------------------------------------------------------------------
// Categorías predeterminadas (sección 3 y 7)
// ---------------------------------------------------------------------------

export const CATEGORIAS_INGRESOS_DEFAULT = [
  { id: 'cat-ing-trabajo', nombre: 'Trabajo', color: '#2e7d32', sistema: false },
  { id: 'cat-ing-freelance', nombre: 'Freelance', color: '#1565c0', sistema: false },
  { id: 'cat-ing-inversiones', nombre: 'Inversiones', color: '#6a1b9a', sistema: false },
  { id: 'cat-ing-regalos', nombre: 'Regalos', color: '#e65100', sistema: false },
  { id: 'cat-ing-otros', nombre: 'Otros', color: '#757575', sistema: true },
];

export const CATEGORIAS_EGRESOS_DEFAULT = [
  { id: 'cat-egr-alimentacion', nombre: 'Alimentación', color: '#d32f2f', sistema: true },
  { id: 'cat-egr-transporte', nombre: 'Transporte', color: '#1976d2', sistema: true },
  { id: 'cat-egr-servicios', nombre: 'Servicios', color: '#7b1fa2', sistema: true },
  { id: 'cat-egr-entretenimiento', nombre: 'Entretenimiento', color: '#f57c00', sistema: true },
  { id: 'cat-egr-salud', nombre: 'Salud', color: '#388e3c', sistema: true },
  { id: 'cat-egr-hogar', nombre: 'Hogar', color: '#00838f', sistema: true },
  { id: 'cat-egr-educacion', nombre: 'Educación', color: '#5d4037', sistema: true },
  { id: 'cat-egr-ropa', nombre: 'Ropa', color: '#c2185b', sistema: true },
  { id: 'cat-egr-ahorro', nombre: 'Ahorro', color: '#4527a0', sistema: true },
  { id: 'cat-egr-otros', nombre: 'Otros', color: '#757575', sistema: true },
];

/**
 * ID de la categoría "Otros" para un tipo dado.
 */
export function idOtros(tipo) {
  return tipo === 'ingresos' ? 'cat-ing-otros' : 'cat-egr-otros';
}

/**
 * Personas de la edición pareja. "Común" es el valor por defecto y el que
 * reciben los movimientos antiguos al migrar.
 * Los ids internos ('el', 'ella') y los de categorías se conservan por
 * compatibilidad con los datos y la nube; los nombres visibles son los de
 * la pareja: Dani 🐥 y Pris ❤️.
 */
export const PERSONAS = [
  { id: 'comun', nombre: 'Común' },
  { id: 'el', nombre: 'Dani 🐥' },
  { id: 'ella', nombre: 'Pris ❤️' },
];

export function esPersonaValida(persona) {
  return PERSONAS.some((p) => p.id === persona);
}

export function normalizarPersona(persona) {
  return esPersonaValida(persona) ? persona : 'comun';
}

export function etiquetaPersona(persona) {
  const encontrada = PERSONAS.find((p) => p.id === normalizarPersona(persona));
  return encontrada ? encontrada.nombre : 'Común';
}

/**
 * Versión del esquema que entiende esta build. Si los datos guardados traen
 * una versión mayor, la app no debe abrirlos: los deja intactos y avisa.
 * v2: persona en movimientos y reglas, reglas de egreso y fondos de ahorro.
 * v3: plan 2027, medidas de salud, checklist de viaje, eliminados (tombstones)
 *     y marcas de reemplazo para la sincronización en la nube.
 * v4: movimientos directos de fondo (abonos y retiros) en `fondoMovimientos`.
 * v5: cotizaciones de vuelos con captura opcional en `cotizacionesVuelo`.
 */
export const VERSION_ESQUEMA = 5;

/**
 * Crea la estructura inicial de datos vacíos.
 */
export function crearDatosVacios(moneda = 'MXN') {
  return {
    version: VERSION_ESQUEMA,
    configuracion: { moneda, tema: 'auto', locale: 'es-MX' },
    categoriasIngresos: CATEGORIAS_INGRESOS_DEFAULT.map((c) => ({ ...c })),
    categoriasEgresos: CATEGORIAS_EGRESOS_DEFAULT.map((c) => ({ ...c })),
    presupuestos: {},
    ingresos: [],
    egresos: [],
    pendientes: [],
    reglasRecurrentes: [],
    fondos: [],
    fondoMovimientos: [],
    plan: null,
    medidas: [],
    viaje: [],
    cotizacionesVuelo: [],
    eliminados: [],
    presupuestosActualizadoEn: '',
    reemplazadoEn: '',
  };
}

/**
 * Migra datos de versiones anteriores a la actual (v2).
 * - v1 → v2: agrega persona ('comun'), tipo de regla ('ingreso') y fondos [].
 * Los campos que ya existen se conservan tal cual.
 */
export function migrar(datos) {
  if (!datos || typeof datos !== 'object') return crearDatosVacios();

  // Asegurar estructura base
  const migrado = {
    version: VERSION_ESQUEMA,
    configuracion: datos.configuracion || { moneda: 'MXN', tema: 'auto', locale: 'es-MX' },
    categoriasIngresos: Array.isArray(datos.categoriasIngresos) ? datos.categoriasIngresos : CATEGORIAS_INGRESOS_DEFAULT.map((c) => ({ ...c })),
    categoriasEgresos: Array.isArray(datos.categoriasEgresos) ? datos.categoriasEgresos : CATEGORIAS_EGRESOS_DEFAULT.map((c) => ({ ...c })),
    presupuestos: datos.presupuestos || {},
    ingresos: (Array.isArray(datos.ingresos) ? datos.ingresos : []).map((m) => ({
      ...m,
      persona: normalizarPersona(m.persona),
    })),
    egresos: (Array.isArray(datos.egresos) ? datos.egresos : []).map((m) => ({
      ...m,
      persona: normalizarPersona(m.persona),
    })),
    pendientes: Array.isArray(datos.pendientes) ? datos.pendientes : [],
    reglasRecurrentes: (Array.isArray(datos.reglasRecurrentes) ? datos.reglasRecurrentes : (Array.isArray(datos.recurrentes) ? datos.recurrentes : [])).map((r) => ({
      ...r,
      tipo: r.tipo === 'egreso' ? 'egreso' : 'ingreso',
      persona: normalizarPersona(r.persona),
    })),
    fondos: Array.isArray(datos.fondos) ? datos.fondos.map((f) => ({ ...f })) : [],
    fondoMovimientos: (Array.isArray(datos.fondoMovimientos) ? datos.fondoMovimientos : []).map((m) => ({
      ...m,
      tipo: m.tipo === 'retiro' ? 'retiro' : 'abono',
      persona: normalizarPersona(m.persona),
    })),
    plan: datos.plan && typeof datos.plan === 'object' && !Array.isArray(datos.plan)
      ? { ...datos.plan }
      : null,
    medidas: (Array.isArray(datos.medidas) ? datos.medidas : []).map((m) => ({
      ...m,
      persona: (m.persona === 'ella' ? 'ella' : 'el'),
    })),
    viaje: (Array.isArray(datos.viaje) ? datos.viaje : []).map((v) => ({
      ...v,
      hecho: Boolean(v.hecho),
    })),
    cotizacionesVuelo: (Array.isArray(datos.cotizacionesVuelo) ? datos.cotizacionesVuelo : []).map((c) => ({ ...c })),
    eliminados: Array.isArray(datos.eliminados) ? datos.eliminados.map((e) => ({ ...e })) : [],
    presupuestosActualizadoEn: datos.presupuestosActualizadoEn || '',
    reemplazadoEn: datos.reemplazadoEn || '',
  };

  // Asegurar moneda
  if (!migrado.configuracion.moneda) migrado.configuracion.moneda = 'MXN';

  // Asegurar que "Otros" existe en categorías
  asegurarOtros(migrado.categoriasIngresos, 'cat-ing-otros', CATEGORIAS_INGRESOS_DEFAULT);
  asegurarOtros(migrado.categoriasEgresos, 'cat-egr-otros', CATEGORIAS_EGRESOS_DEFAULT);

  return migrado;
}

function asegurarOtros(categorias, idOtrosCat, defaults) {
  if (!categorias.find((c) => c.id === idOtrosCat)) {
    const def = defaults.find((c) => c.id === idOtrosCat);
    if (def) categorias.push({ ...def });
  }
}

// ---------------------------------------------------------------------------
// Creación de registros
// ---------------------------------------------------------------------------

/**
 * Crea un ingreso nuevo.
 */
export function crearIngreso(input, opciones = {}) {
  const ahora = opciones.ahora || new Date();
  const monto = input.monto; // Ya en centavos
  const fecha = input.fecha; // YYYY-MM-DD
  const hoy = opciones.hoy || hoyLocal(ahora);

  // Validaciones
  if (!monto || monto <= 0) throw new Error('El monto debe ser mayor a 0.');
  if (monto > MAX_CENTAVOS) throw new Error('El monto excede el máximo permitido.');
  if (!fecha) throw new Error('La fecha es obligatoria.');
  if (fecha > hoy) throw new Error('La fecha no puede estar en el futuro.');
  if (!input.categoriaId) throw new Error('La categoría es obligatoria.');
  if (input.persona !== undefined && !esPersonaValida(input.persona)) {
    throw new Error('La persona no es válida.');
  }

  const ts = ahora.toISOString();
  const persona = normalizarPersona(input.persona);
  return {
    id: opciones.id || createId(),
    monto,
    fecha,
    categoriaId: input.categoriaId,
    nota: input.nota || '',
    persona,
    reglaId: input.reglaId || null,
    autoGenerado: Boolean(input.autoGenerado),
    creadoEn: ts,
    actualizadoEn: ts,
  };
}

/**
 * Crea un egreso nuevo.
 */
export function crearEgreso(input, opciones = {}) {
  const ahora = opciones.ahora || new Date();
  const monto = input.monto;
  const fecha = input.fecha;
  const hoy = opciones.hoy || hoyLocal(ahora);

  if (!monto || monto <= 0) throw new Error('El monto debe ser mayor a 0.');
  if (monto > MAX_CENTAVOS) throw new Error('El monto excede el máximo permitido.');
  if (!fecha) throw new Error('La fecha es obligatoria.');
  if (fecha > hoy) throw new Error('La fecha no puede estar en el futuro.');
  if (!input.categoriaId) throw new Error('La categoría es obligatoria.');
  if (input.persona !== undefined && !esPersonaValida(input.persona)) {
    throw new Error('La persona no es válida.');
  }

  const ts = ahora.toISOString();
  const persona = normalizarPersona(input.persona);
  return {
    id: opciones.id || createId(),
    monto,
    fecha,
    categoriaId: input.categoriaId,
    nota: input.nota || '',
    persona,
    reglaId: input.reglaId || null,
    autoGenerado: Boolean(input.autoGenerado),
    creadoEn: ts,
    actualizadoEn: ts,
  };
}

/**
 * Crea un pendiente nuevo.
 */
export function crearPendiente(input, opciones = {}) {
  const ahora = opciones.ahora || new Date();
  const titulo = (input.titulo || '').trim();

  if (!titulo) throw new Error('El título es obligatorio.');

  const ts = ahora.toISOString();
  return {
    id: opciones.id || createId(),
    titulo,
    fechaLimite: input.fechaLimite || '',
    estado: 'pendiente',
    nota: input.nota || '',
    creadoEn: ts,
    actualizadoEn: ts,
  };
}

/**
 * Crea una regla recurrente nueva.
 */
export function crearReglaRecurrente(input, opciones = {}) {
  const ahora = opciones.ahora || new Date();
  const monto = input.monto;
  const tipo = input.tipo === 'egreso' ? 'egreso' : 'ingreso';

  if (!monto || monto <= 0) throw new Error('El monto debe ser mayor a 0.');
  if (input.tipo !== undefined && input.tipo !== 'ingreso' && input.tipo !== 'egreso') {
    throw new Error('El tipo de regla debe ser ingreso o egreso.');
  }
  if (!input.categoriaId) throw new Error('La categoría es obligatoria.');
  if (!input.fechaInicio) throw new Error('La fecha de inicio es obligatoria.');
  if (!['semanal', 'quincenal', 'mensual'].includes(input.frecuencia)) {
    throw new Error('La frecuencia debe ser semanal, quincenal o mensual.');
  }
  if (input.persona !== undefined && !esPersonaValida(input.persona)) {
    throw new Error('La persona no es válida.');
  }

  const ts = ahora.toISOString();
  return {
    id: opciones.id || createId(),
    tipo,
    monto,
    categoriaId: input.categoriaId,
    nota: input.nota || '',
    frecuencia: input.frecuencia,
    fechaInicio: input.fechaInicio,
    persona: normalizarPersona(input.persona),
    activa: true,
    omitidas: [],
    creadoEn: ts,
    actualizadoEn: ts,
  };
}

/**
 * Edita una regla recurrente (por ejemplo si el monto sube o baja).
 * Devuelve una regla nueva con los cambios validados; conserva id, creadoEn,
 * activa y omitidas. Los movimientos ya generados no se tocan: los próximos
 * que genere la regla usarán los datos nuevos.
 */
export function actualizarReglaRecurrente(regla, cambios = {}, opciones = {}) {
  if (!regla || typeof regla !== 'object') throw new Error('La regla no existe.');
  const ahora = opciones.ahora || new Date();

  const tipo = cambios.tipo !== undefined ? cambios.tipo : regla.tipo;
  if (tipo !== 'ingreso' && tipo !== 'egreso') {
    throw new Error('El tipo de regla debe ser ingreso o egreso.');
  }

  const monto = cambios.monto !== undefined ? cambios.monto : regla.monto;
  if (!monto || monto <= 0) throw new Error('El monto debe ser mayor a 0.');
  if (!Number.isInteger(monto)) throw new Error('El monto no es válido.');
  if (monto > MAX_CENTAVOS) throw new Error('El monto excede el máximo permitido.');

  const categoriaId = cambios.categoriaId !== undefined ? cambios.categoriaId : regla.categoriaId;
  if (!categoriaId) throw new Error('La categoría es obligatoria.');

  const fechaInicio = cambios.fechaInicio !== undefined ? cambios.fechaInicio : regla.fechaInicio;
  if (!fechaInicio) throw new Error('La fecha de inicio es obligatoria.');

  const frecuencia = cambios.frecuencia !== undefined ? cambios.frecuencia : regla.frecuencia;
  if (!['semanal', 'quincenal', 'mensual'].includes(frecuencia)) {
    throw new Error('La frecuencia debe ser semanal, quincenal o mensual.');
  }

  const persona = cambios.persona !== undefined ? cambios.persona : regla.persona;
  if (persona !== undefined && !esPersonaValida(persona)) {
    throw new Error('La persona no es válida.');
  }

  const nota = cambios.nota !== undefined ? String(cambios.nota || '').trim() : (regla.nota || '');

  return {
    ...regla,
    tipo,
    monto,
    categoriaId,
    nota,
    frecuencia,
    fechaInicio,
    persona: normalizarPersona(persona),
    actualizadoEn: ahora.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Filtros y búsqueda
// ---------------------------------------------------------------------------

/**
 * Filtra ingresos por mes y/o categoría.
 */
export function filtrarIngresos(ingresos, mes, categoriaId) {
  return ingresos.filter((ing) => {
    if (mes && mesDe(ing.fecha) !== mes) return false;
    if (categoriaId && ing.categoriaId !== categoriaId) return false;
    return true;
  });
}

/**
 * Filtra egresos por mes y/o categoría.
 */
export function filtrarEgresos(egresos, mes, categoriaId) {
  return egresos.filter((egr) => {
    if (mes && mesDe(egr.fecha) !== mes) return false;
    if (categoriaId && egr.categoriaId !== categoriaId) return false;
    return true;
  });
}

/**
 * Filtra pendientes por estado.
 */
export function filtrarPendientes(pendientes, estado) {
  if (!estado || estado === 'todos') return pendientes;
  return pendientes.filter((p) => p.estado === estado);
}

// ---------------------------------------------------------------------------
// Ordenamiento
// ---------------------------------------------------------------------------

/**
 * Ordena pendientes: vencidos primero, sin fecha al final.
 */
export function ordenarPendientes(pendientes, hoy) {
  return [...pendientes].sort((a, b) => {
    // Pendientes antes que completadas
    if (a.estado !== b.estado) {
      return a.estado === 'completada' ? 1 : -1;
    }
    // Sin fecha al final
    if (!a.fechaLimite && !b.fechaLimite) return 0;
    if (!a.fechaLimite) return 1;
    if (!b.fechaLimite) return -1;
    // Por fecha límite ascendente
    return compararFechas(a.fechaLimite, b.fechaLimite);
  });
}

/**
 * Ordena ingresos por fecha descendente.
 */
export function ordenarPorFechaDesc(items) {
  return [...items].sort((a, b) => compararFechas(b.fecha, a.fecha));
}

/**
 * Ordena egresos por fecha descendente.
 */
export function ordenarEgresos(egresos) {
  return ordenarPorFechaDesc(egresos);
}

/**
 * Ordena ingresos por fecha descendente.
 */
export function ordenarIngresos(ingresos) {
  return ordenarPorFechaDesc(ingresos);
}

// ---------------------------------------------------------------------------
// Balance y resumen (sección 9)
// ---------------------------------------------------------------------------

/**
 * Calcula el balance de un mes: ingresos - egresos.
 */
export function balanceMensual(ingresos, egresos, mes) {
  const totalIngresos = filtrarIngresos(ingresos, mes).reduce((sum, i) => sum + i.monto, 0);
  const totalEgresos = filtrarEgresos(egresos, mes).reduce((sum, e) => sum + e.monto, 0);
  return {
    totalIngresos,
    totalEgresos,
    balance: totalIngresos - totalEgresos,
  };
}

/**
 * Calcula gastos por categoría en un mes.
 */
export function gastosPorCategoria(egresos, mes, categoriasEgresos) {
  const egresosMes = filtrarEgresos(egresos, mes);
  const resultado = {};

  for (const cat of categoriasEgresos) {
    const total = egresosMes
      .filter((e) => e.categoriaId === cat.id)
      .reduce((sum, e) => sum + e.monto, 0);
    resultado[cat.id] = total;
  }

  return resultado;
}

// ---------------------------------------------------------------------------
// Presupuestos (sección 8)
// ---------------------------------------------------------------------------

/**
 * Calcula el porcentaje usado de un presupuesto.
 * Sin presupuesto definido devuelve null.
 */
export function porcentajePresupuesto(gasto, presupuesto) {
  if (!presupuesto || presupuesto <= 0) return null;
  return Math.floor((gasto * 100) / presupuesto);
}

/**
 * Determina el nivel de alerta según el porcentaje real.
 * Umbrales: verde < 75, amarillo >= 75 y < 90, naranja >= 90 y < 100, rojo >= 100.
 */
export function nivelAlerta(porcentajeReal) {
  if (porcentajeReal === null) return { nivel: 'sin-presupuesto', etiqueta: 'Sin presupuesto', color: 'gris' };
  if (porcentajeReal >= 100) return { nivel: 'excedido', etiqueta: 'Excedido', color: 'rojo' };
  if (porcentajeReal >= 90) return { nivel: 'muy-cerca', etiqueta: 'Muy cerca', color: 'naranja' };
  if (porcentajeReal >= 75) return { nivel: 'cerca', etiqueta: 'Cerca del límite', color: 'amarillo' };
  return { nivel: 'normal', etiqueta: 'Normal', color: 'verde' };
}

/**
 * Resumen de presupuesto por categoría para un mes.
 */
export function resumenPresupuestos(egresos, mes, categoriasEgresos, presupuestos) {
  const gastos = gastosPorCategoria(egresos, mes, categoriasEgresos);
  const resultado = [];

  for (const cat of categoriasEgresos) {
    const gasto = gastos[cat.id] || 0;
    const presupuesto = presupuestos[cat.id];
    const porcentaje = porcentajePresupuesto(gasto, presupuesto);
    const alerta = nivelAlerta(porcentaje);
    const restante = presupuesto ? presupuesto - gasto : null;

    resultado.push({
      categoriaId: cat.id,
      categoriaNombre: cat.nombre,
      categoriaColor: cat.color,
      gasto,
      presupuesto,
      porcentaje,
      alerta,
      restante,
    });
  }

  return resultado;
}

// ---------------------------------------------------------------------------
// Ingresos recurrentes (sección 6)
// ---------------------------------------------------------------------------

/**
 * Calcula las fechas de ocurrencia de una regla entre fechaInicio y fechaFin.
 */
export function calcularOcurrencias(regla, fechaFin) {
  const ocurrencias = [];
  const fechaInicio = regla.fechaInicio;

  if (fechaInicio > fechaFin) return ocurrencias;

  const frecuencia = regla.frecuencia;

  if (frecuencia === 'semanal') {
    let actual = fechaInicio;
    while (actual <= fechaFin) {
      if (!regla.omitidas.includes(actual)) {
        ocurrencias.push(actual);
      }
      actual = sumarDias(actual, 7);
    }
  } else if (frecuencia === 'quincenal') {
    // Quincena mexicana: días 15 y último día de cada mes
    const [anioInicio, mesInicio] = fechaInicio.split('-').map(Number);
    const [anioFin, mesFin] = fechaFin.split('-').map(Number);

    let anio = anioInicio;
    let mes = mesInicio;

    while (anio < anioFin || (anio === anioFin && mes <= mesFin)) {
      const mesStr = `${anio}-${String(mes).padStart(2, '0')}`;
      const ultimoDia = ultimoDiaDelMes(mesStr);
      const dia15 = `${mesStr}-15`;

      // Día 15 si el mes lo permite y está en rango
      if (dia15 >= fechaInicio && dia15 <= fechaFin) {
        if (!regla.omitidas.includes(dia15)) {
          ocurrencias.push(dia15);
        }
      }

      // Último día del mes
      if (ultimoDia >= fechaInicio && ultimoDia <= fechaFin) {
        if (!regla.omitidas.includes(ultimoDia)) {
          ocurrencias.push(ultimoDia);
        }
      }

      mes++;
      if (mes > 12) {
        mes = 1;
        anio++;
      }
    }
  } else if (frecuencia === 'mensual') {
    // Mismo día del mes que fechaInicio
    const diaReferencia = parseInt(fechaInicio.split('-')[2], 10);
    const [anioInicio, mesInicio] = fechaInicio.split('-').map(Number);
    const [anioFin, mesFin] = fechaFin.split('-').map(Number);

    let anio = anioInicio;
    let mes = mesInicio;

    while (anio < anioFin || (anio === anioFin && mes <= mesFin)) {
      const mesStr = `${anio}-${String(mes).padStart(2, '0')}`;
      const ultimo = ultimoDiaDelMes(mesStr);
      const ultimoDia = parseInt(ultimo.split('-')[2], 10);

      const dia = Math.min(diaReferencia, ultimoDia);
      const fecha = `${mesStr}-${String(dia).padStart(2, '0')}`;

      if (!regla.omitidas.includes(fecha)) {
        ocurrencias.push(fecha);
      }

      mes++;
      if (mes > 12) {
        mes = 1;
        anio++;
      }
    }
  }

  return ocurrencias;
}

/**
 * Genera movimientos pendientes de reglas recurrentes (ingresos y egresos).
 * Idempotente: no duplica si ya existe (reglaId + fecha) en la lista que toca.
 * Retorna { datos, generados, generadosIngresos, generadosEgresos }.
 */
export function generarRecurrentesPendientes(datos, hoy) {
  let generadosIngresos = 0;
  let generadosEgresos = 0;
  const ingresos = [...datos.ingresos];
  const egresos = [...datos.egresos];
  const reglas = [...datos.reglasRecurrentes];

  for (const regla of reglas) {
    if (!regla.activa) continue;

    const esEgreso = regla.tipo === 'egreso';
    const lista = esEgreso ? egresos : ingresos;
    const persona = normalizarPersona(regla.persona);
    const ocurrencias = calcularOcurrencias(regla, hoy);

    for (const fecha of ocurrencias) {
      // Verificar si ya existe un movimiento para esta regla y fecha
      const existe = lista.find(
        (mov) => mov.reglaId === regla.id && mov.fecha === fecha
      );
      if (existe) continue;

      const movimiento = {
        id: createId(),
        monto: regla.monto,
        fecha,
        categoriaId: regla.categoriaId,
        nota: regla.nota
          ? `${regla.nota} (recurrente)`
          : (esEgreso ? 'Egreso recurrente' : 'Ingreso recurrente'),
        persona,
        reglaId: regla.id,
        autoGenerado: true,
        creadoEn: nowISO(),
        actualizadoEn: nowISO(),
      };

      if (esEgreso) {
        egresos.push(movimiento);
        generadosEgresos++;
      } else {
        ingresos.push(movimiento);
        generadosIngresos++;
      }
    }
  }

  return {
    datos: { ...datos, ingresos, egresos },
    generados: generadosIngresos + generadosEgresos,
    generadosIngresos,
    generadosEgresos,
  };
}

/**
 * Calcula las próximas ocurrencias en los próximos N días.
 */
export function proximasOcurrencias(reglas, hoy, dias = 7) {
  const fechaFin = sumarDias(hoy, dias);
  const resultado = [];

  for (const regla of reglas) {
    if (!regla.activa) continue;
    const ocurrencias = calcularOcurrencias(regla, fechaFin);
    for (const fecha of ocurrencias) {
      if (fecha >= hoy && fecha <= fechaFin) {
        resultado.push({
          reglaId: regla.id,
          tipo: regla.tipo === 'egreso' ? 'egreso' : 'ingreso',
          monto: regla.monto,
          categoriaId: regla.categoriaId,
          nota: regla.nota,
          persona: normalizarPersona(regla.persona),
          fecha,
        });
      }
    }
  }

  // Ordenar por fecha
  resultado.sort((a, b) => compararFechas(a.fecha, b.fecha));
  return resultado;
}

// ---------------------------------------------------------------------------
// Resumen por persona (edición pareja)
// ---------------------------------------------------------------------------

/**
 * Totales del mes por persona: ingresos, egresos y balance.
 * Incluye siempre a las tres personas, aunque estén en cero.
 */
export function resumenPorPersona(datos, mes) {
  const ingresos = datos.ingresos || [];
  const egresos = datos.egresos || [];

  return PERSONAS.map((p) => {
    const totalIngresos = ingresos
      .filter((m) => mesDe(m.fecha) === mes && normalizarPersona(m.persona) === p.id)
      .reduce((suma, m) => suma + m.monto, 0);
    const totalEgresos = egresos
      .filter((m) => mesDe(m.fecha) === mes && normalizarPersona(m.persona) === p.id)
      .reduce((suma, m) => suma + m.monto, 0);

    return {
      persona: p.id,
      nombre: p.nombre,
      ingresos: totalIngresos,
      egresos: totalEgresos,
      balance: totalIngresos - totalEgresos,
    };
  });
}

// ---------------------------------------------------------------------------
// Fondos de ahorro (metas vinculadas a una categoría de egreso)
// ---------------------------------------------------------------------------

const FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Categoría de ingreso que se crea sola para reflejar los retiros de fondos. */
export const CATEGORIA_RETIRO_FONDO_ID = 'cat-ing-retiro-fondos';
const CATEGORIA_RETIRO_FONDO = {
  id: CATEGORIA_RETIRO_FONDO_ID,
  nombre: 'Retiro de fondos',
  color: '#607d8b',
  sistema: true,
};

function asegurarCategoriaRetiroFondo(datos) {
  datos.categoriasIngresos = datos.categoriasIngresos || [];
  if (!datos.categoriasIngresos.some((c) => c.id === CATEGORIA_RETIRO_FONDO_ID)) {
    datos.categoriasIngresos.push({ ...CATEGORIA_RETIRO_FONDO });
  }
}

/**
 * Crea un fondo nuevo. El fondo suma automáticamente todos los egresos
 * registrados en su categoría, además del saldo inicial.
 */
export function crearFondo(input, opciones = {}) {
  const ahora = opciones.ahora || new Date();
  const nombre = (input.nombre || '').trim();

  if (!nombre) throw new Error('El nombre del fondo es obligatorio.');
  if (!input.categoriaId) throw new Error('La categoría es obligatoria.');

  const objetivo = input.objetivo;
  if (!Number.isInteger(objetivo) || objetivo <= 0) {
    throw new Error('El objetivo debe ser un monto mayor a 0.');
  }
  if (objetivo > MAX_CENTAVOS) throw new Error('El objetivo excede el máximo permitido.');

  const saldoInicial = input.saldoInicial === undefined || input.saldoInicial === null
    ? 0
    : input.saldoInicial;
  if (!Number.isInteger(saldoInicial) || saldoInicial < 0) {
    throw new Error('El saldo inicial no es válido.');
  }

  const fechaObjetivo = input.fechaObjetivo || '';
  if (fechaObjetivo && !FECHA_ISO.test(fechaObjetivo)) {
    throw new Error('La fecha objetivo no es válida.');
  }

  const ts = ahora.toISOString();
  return {
    id: opciones.id || createId(),
    nombre,
    categoriaId: input.categoriaId,
    saldoInicial,
    objetivo,
    fechaObjetivo,
    nota: input.nota || '',
    creadoEn: ts,
    actualizadoEn: ts,
  };
}

/**
 * Crea un movimiento directo de un fondo: abono (entra dinero) o retiro (sale).
 * Es independiente de ingresos y egresos: un abono directo NO genera un egreso
 * presupuestario. `monto` va en centavos positivos; el signo lo da `tipo`.
 * Los movimientos son inmutables: para corregir uno se elimina y se crea otro.
 */
export function crearMovimientoFondo(input, opciones = {}) {
  const ahora = opciones.ahora || new Date();
  const hoy = opciones.hoy || hoyLocal(ahora);
  const tipo = input.tipo === 'abono' || input.tipo === 'retiro' ? input.tipo : null;
  if (!tipo) throw new Error('El tipo debe ser abono o retiro.');
  if (!input.fondoId) throw new Error('El fondo es obligatorio.');

  const monto = input.monto;
  if (!monto || monto <= 0) throw new Error('El monto debe ser mayor a 0.');
  if (!Number.isInteger(monto)) throw new Error('El monto no es válido.');
  if (monto > MAX_CENTAVOS) throw new Error('El monto excede el máximo permitido.');

  const fecha = input.fecha;
  if (!FECHA_ISO.test(fecha || '')) throw new Error('La fecha es obligatoria.');
  if (fecha > hoy) throw new Error('La fecha no puede estar en el futuro.');

  if (input.persona !== undefined && !esPersonaValida(input.persona)) {
    throw new Error('La persona no es válida.');
  }

  const ts = ahora.toISOString();
  return {
    id: opciones.id || createId(),
    fondoId: input.fondoId,
    tipo,
    monto,
    fecha,
    persona: normalizarPersona(input.persona),
    nota: typeof input.nota === 'string' ? input.nota.trim() : '',
    creadoEn: ts,
    actualizadoEn: ts,
  };
}

/**
 * Abono a un fondo con su reflejo en el presupuesto: crea el movimiento de
 * fondo y, además, un egreso en la categoría vinculada al fondo (con
 * `fondoMovimientoId`). Así el ahorro se ve en Inicio, en Egresos y en el
 * presupuesto; el fondo y el Plan lo cuentan una sola vez (el egreso vinculado
 * se excluye de sus sumas porque ya cuenta el abono).
 * No modifica `datos`: devuelve { movimiento, egreso } para que la app los
 * agregue a sus listas.
 */
export function crearAbonoFondo(datos, input, opciones = {}) {
  const fondo = (datos.fondos || []).find((f) => f.id === input.fondoId);
  if (!fondo) throw new Error('El fondo no existe.');
  if (!fondo.categoriaId) throw new Error('El fondo no tiene una categoría vinculada.');

  const movimiento = crearMovimientoFondo({ ...input, tipo: 'abono' }, opciones);
  const egreso = crearEgreso({
    monto: movimiento.monto,
    fecha: movimiento.fecha,
    categoriaId: fondo.categoriaId,
    nota: movimiento.nota,
    persona: movimiento.persona,
  }, { ahora: opciones.ahora, hoy: opciones.hoy });
  egreso.fondoMovimientoId = movimiento.id;
  movimiento.egresoId = egreso.id;

  return { movimiento, egreso };
}

/**
 * Retiro de un fondo con su reflejo en el presupuesto: crea el movimiento de
 * fondo y un ingreso en la categoría «Retiro de fondos» (con
 * `fondoMovimientoId`). No permite retirar más que el saldo actual del fondo.
 * No modifica `datos` salvo asegurar que exista la categoría de retiro.
 * Devuelve { movimiento, ingreso }.
 */
export function crearRetiroFondo(datos, input, opciones = {}) {
  const fondo = (datos.fondos || []).find((f) => f.id === input.fondoId);
  if (!fondo) throw new Error('El fondo no existe.');

  const ahora = opciones.ahora || new Date();
  const hoy = opciones.hoy || hoyLocal(ahora);
  const movimiento = crearMovimientoFondo({ ...input, tipo: 'retiro' }, { ...opciones, ahora, hoy });

  const saldo = calcularFondos(datos, hoy).find((f) => f.id === fondo.id);
  if (saldo && movimiento.monto > saldo.actual) {
    throw new Error('El retiro no puede ser mayor al saldo actual del fondo.');
  }

  asegurarCategoriaRetiroFondo(datos);
  const ingreso = crearIngreso({
    monto: movimiento.monto,
    fecha: movimiento.fecha,
    categoriaId: CATEGORIA_RETIRO_FONDO_ID,
    nota: movimiento.nota,
    persona: movimiento.persona,
  }, { ahora, hoy });
  ingreso.fondoMovimientoId = movimiento.id;
  movimiento.ingresoId = ingreso.id;

  return { movimiento, ingreso };
}

/**
 * Meses completos entre dos fechas YYYY-MM-DD (mínimo 0).
 */
export function mesesHasta(desde, hasta) {
  if (!FECHA_ISO.test(desde || '') || !FECHA_ISO.test(hasta || '')) return null;
  const [ay, am] = desde.split('-').map(Number);
  const [by, bm] = hasta.split('-').map(Number);
  // Diferencia de meses calendario (incluye el mes en curso como mes de ahorro).
  const meses = (by - ay) * 12 + (bm - am);
  return Math.max(0, meses);
}

/**
 * Una copia de conflicto es la versión perdedora que la fusión conserva con
 * id `<id>-conflicto-<huella>` y `conflicto: true`. No debe sumar al saldo ni
 * al ahorro del mes (no contar dos veces); el usuario decide si la usa o la
 * elimina. Una edición revivida contra un borrado conserva el id original
 * (id === conflictoDe) y sí cuenta.
 */
export function esCopiaConflicto(mov) {
  return Boolean(mov && mov.conflicto && mov.conflictoDe && mov.id !== mov.conflictoDe);
}

/**
 * Calcula el estado de cada fondo:
 * actual = saldo inicial + egresos manuales de su categoría (todo el historial)
 *          + abonos − retiros.
 * Los egresos creados automáticamente por un abono (`fondoMovimientoId`) NO se
 * suman otra vez: ya cuentan como abono. Las copias en conflicto no suman
 * hasta que se elija una versión.
 * El saldo siempre se calcula en memoria; nunca se guarda como verdad.
 * Devuelve los fondos con actual, aportado (egresos manuales de la categoría),
 * abonos, retiros, movimientos, enConflicto, faltante, porcentaje,
 * mesesRestantes, sugeridoMensual y completo.
 */
export function calcularFondos(datos, hoy = hoyLocal()) {
  const fondos = datos.fondos || [];
  const egresos = datos.egresos || [];
  const movimientos = datos.fondoMovimientos || [];

  return fondos.map((fondo) => {
    const aportado = egresos
      .filter((e) => e.categoriaId === fondo.categoriaId && !e.fondoMovimientoId)
      .reduce((suma, e) => suma + e.monto, 0);
    const delFondo = movimientos.filter((m) => m && m.fondoId === fondo.id);
    const vigentes = delFondo.filter((m) => !esCopiaConflicto(m));
    const abonos = vigentes
      .filter((m) => m.tipo === 'abono')
      .reduce((suma, m) => suma + m.monto, 0);
    const retiros = vigentes
      .filter((m) => m.tipo === 'retiro')
      .reduce((suma, m) => suma + m.monto, 0);

    const actual = (fondo.saldoInicial || 0) + aportado + abonos - retiros;
    const faltante = Math.max(0, fondo.objetivo - actual);
    const porcentaje = fondo.objetivo > 0 && actual > 0
      ? Math.min(100, Math.round((actual / fondo.objetivo) * 100))
      : 0;
    const mesesRestantes = fondo.fechaObjetivo ? mesesHasta(hoy, fondo.fechaObjetivo) : null;
    const sugeridoMensual = faltante === 0
      ? 0
      : (mesesRestantes && mesesRestantes > 0 ? Math.ceil(faltante / mesesRestantes) : faltante);

    return {
      ...fondo,
      aportado,
      abonos,
      retiros,
      movimientos: delFondo.length,
      enConflicto: delFondo.length - vigentes.length,
      actual,
      faltante,
      porcentaje,
      mesesRestantes,
      sugeridoMensual,
      completo: faltante === 0,
    };
  });
}

// ---------------------------------------------------------------------------
// Exportar a CSV (para Excel / Google Sheets)
// ---------------------------------------------------------------------------

function campoCSV(valor) {
  const texto = valor === undefined || valor === null ? '' : String(valor);
  if (/[",\r\n]/.test(texto)) {
    return `"${texto.replace(/"/g, '""')}"`;
  }
  return texto;
}

/**
 * Genera un CSV con todos los movimientos (ingresos y egresos) ordenados por
 * fecha. Columnas: Fecha, Tipo, Categoría, Monto, Persona, Nota.
 * El monto va en pesos con dos decimales (sin símbolo de moneda).
 */
export function generarCSV(datos) {
  const catsIng = new Map((datos.categoriasIngresos || []).map((c) => [c.id, c.nombre]));
  const catsEgr = new Map((datos.categoriasEgresos || []).map((c) => [c.id, c.nombre]));

  const movimientos = [
    ...(datos.ingresos || []).map((m) => ({
      fecha: m.fecha,
      tipo: 'Ingreso',
      categoria: catsIng.get(m.categoriaId) || 'Sin categoría',
      monto: m.monto,
      persona: etiquetaPersona(m.persona),
      nota: m.nota || '',
    })),
    ...(datos.egresos || []).map((m) => ({
      fecha: m.fecha,
      tipo: 'Egreso',
      categoria: catsEgr.get(m.categoriaId) || 'Sin categoría',
      monto: m.monto,
      persona: etiquetaPersona(m.persona),
      nota: m.nota || '',
    })),
  ].sort((a, b) => {
    if (a.fecha !== b.fecha) return a.fecha < b.fecha ? -1 : 1;
    if (a.tipo !== b.tipo) return a.tipo === 'Ingreso' ? -1 : 1;
    return 0;
  });

  const filas = [['Fecha', 'Tipo', 'Categoría', 'Monto', 'Persona', 'Nota']];
  for (const m of movimientos) {
    filas.push([m.fecha, m.tipo, m.categoria, (m.monto / 100).toFixed(2), m.persona, m.nota]);
  }

  return filas.map((fila) => fila.map(campoCSV).join(',')).join('\r\n') + '\r\n';
}

// ---------------------------------------------------------------------------
// Plan 2027, salud (peso/medidas), checklist de viaje y fusión en la nube
// ---------------------------------------------------------------------------

export function crearPlan(input, opciones = {}) {
  const ahora = opciones.ahora || new Date();
  const nombre = (input.nombre || '').trim();
  if (!nombre) throw new Error('El nombre del plan es obligatorio.');

  const metas = (input.metas || []).map((m) => {
    if (!m || !FECHA_ISO.test(m.desde || '') || !Number.isInteger(m.monto) || m.monto <= 0) {
      throw new Error('Cada meta de ahorro necesita fecha «desde» y monto mayor a 0.');
    }
    return { desde: m.desde, monto: m.monto };
  }).sort((a, b) => (a.desde < b.desde ? -1 : a.desde > b.desde ? 1 : 0));
  if (metas.length === 0) throw new Error('El plan necesita al menos una meta de ahorro.');

  const ts = ahora.toISOString();
  return {
    id: opciones.id || 'plan-2027',
    nombre,
    fondoId: input.fondoId || null,
    metas,
    activo: input.activo !== false,
    creadoEn: ts,
    actualizadoEn: ts,
  };
}

/**
 * Monto de ahorro mensual que corresponde a un mes YYYY-MM según los tramos
 * del plan (el último tramo cuya fecha «desde» ya empezó).
 */
export function metaAhorroDelMes(plan, mes) {
  if (!plan || !Array.isArray(plan.metas) || !mes) return null;
  let monto = null;
  for (const meta of plan.metas) {
    if ((meta.desde || '').slice(0, 7) <= mes) monto = meta.monto;
  }
  return monto;
}

/**
 * Resumen del Plan 2027 para un mes: meta de ahorro del mes, ahorro real y
 * avance del fondo.
 *
 * Ahorro del mes = egresos del mes en la categoría del fondo (camino clásico)
 *                + abonos directos del mes al fondo del plan
 *                − retiros directos del mes de ese fondo.
 * Así da igual si el aporte se registra como egreso «Ahorro Japón» o con el
 * botón «+ Abonar»: cada peso cuenta una sola vez. Un retiro resta.
 */
export function resumenPlan(datos, mes, hoy = hoyLocal()) {
  const plan = datos.plan;
  if (!plan || plan.activo === false) return null;

  const fondo = plan.fondoId
    ? calcularFondos(datos, hoy).find((f) => f.id === plan.fondoId) || null
    : null;
  const categoriaAhorro = fondo ? fondo.categoriaId : (plan.categoriaAhorroId || null);
  const metaAhorro = metaAhorroDelMes(plan, mes);

  // Los egresos creados por un abono (fondoMovimientoId) se excluyen aquí
  // porque ya cuentan como abono; los egresos manuales de la categoría sí suman.
  const egresosMes = categoriaAhorro
    ? (datos.egresos || [])
      .filter((e) => e.categoriaId === categoriaAhorro && !e.fondoMovimientoId && mesDe(e.fecha) === mes)
      .reduce((suma, e) => suma + e.monto, 0)
    : 0;
  const movsPlan = fondo
    ? (datos.fondoMovimientos || []).filter((m) => m && m.fondoId === fondo.id && !esCopiaConflicto(m) && mesDe(m.fecha) === mes)
    : [];
  const abonosMes = movsPlan
    .filter((m) => m.tipo === 'abono')
    .reduce((suma, m) => suma + m.monto, 0);
  const retirosMes = movsPlan
    .filter((m) => m.tipo === 'retiro')
    .reduce((suma, m) => suma + m.monto, 0);

  const ahorroMes = egresosMes + abonosMes - retirosMes;
  const porcentajeAhorro = metaAhorro && ahorroMes > 0
    ? Math.min(100, Math.round((ahorroMes / metaAhorro) * 100))
    : 0;

  return {
    nombre: plan.nombre || 'Plan',
    metaAhorro,
    ahorroMes,
    ahorroMesDetalle: { egresos: egresosMes, abonos: abonosMes, retiros: retirosMes },
    porcentajeAhorro,
    completoMes: Boolean(metaAhorro) && ahorroMes >= metaAhorro,
    fondo,
  };
}

/**
 * Registro de peso y/o cintura. Peso en gramos (105 kg = 105000) y cintura
 * en centímetros (número). Al menos uno de los dos es obligatorio.
 */
export function crearMedida(input, opciones = {}) {
  const ahora = opciones.ahora || new Date();
  const hoy = opciones.hoy || hoyLocal(ahora);
  const fecha = input.fecha;

  if (!FECHA_ISO.test(fecha || '')) throw new Error('La fecha es obligatoria.');
  if (fecha > hoy) throw new Error('La fecha no puede estar en el futuro.');

  const persona = input.persona === 'ella' ? 'ella' : 'el';
  const pesoGr = input.pesoGr === undefined || input.pesoGr === null ? null : input.pesoGr;
  const cinturaCm = input.cinturaCm === undefined || input.cinturaCm === null ? null : input.cinturaCm;

  if (pesoGr === null && cinturaCm === null) throw new Error('Registra al menos peso o cintura.');
  if (pesoGr !== null && (!Number.isInteger(pesoGr) || pesoGr <= 0 || pesoGr > 500000)) {
    throw new Error('El peso no es válido.');
  }
  if (cinturaCm !== null && (typeof cinturaCm !== 'number' || !Number.isFinite(cinturaCm) || cinturaCm <= 0 || cinturaCm > 300)) {
    throw new Error('La cintura no es válida.');
  }

  const ts = ahora.toISOString();
  return {
    id: opciones.id || createId(),
    fecha,
    persona,
    pesoGr,
    cinturaCm,
    nota: input.nota || '',
    creadoEn: ts,
    actualizadoEn: ts,
  };
}

/**
 * Progreso de una persona: primer y último peso/cintura y cambio acumulado.
 */
export function calcularProgresoMedidas(medidas, persona) {
  const regs = (medidas || [])
    .filter((m) => (m.persona === 'ella' ? 'ella' : 'el') === persona)
    .sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));

  const conPeso = regs.filter((m) => typeof m.pesoGr === 'number');
  const conCintura = regs.filter((m) => typeof m.cinturaCm === 'number');
  const primero = conPeso[0] || null;
  const ultimo = conPeso[conPeso.length - 1] || null;
  const primeraCintura = conCintura[0] || null;
  const ultimaCintura = conCintura[conCintura.length - 1] || null;

  return {
    persona,
    registros: regs.length,
    pesoInicialGr: primero ? primero.pesoGr : null,
    pesoActualGr: ultimo ? ultimo.pesoGr : null,
    cambioPesoGr: primero && ultimo ? ultimo.pesoGr - primero.pesoGr : null,
    cinturaInicialCm: primeraCintura ? primeraCintura.cinturaCm : null,
    cinturaActualCm: ultimaCintura ? ultimaCintura.cinturaCm : null,
    cambioCinturaCm: primeraCintura && ultimaCintura
      ? Math.round((ultimaCintura.cinturaCm - primeraCintura.cinturaCm) * 10) / 10
      : null,
  };
}

export function crearItemViaje(input, opciones = {}) {
  const ahora = opciones.ahora || new Date();
  const texto = (input.texto || '').trim();
  if (!texto) throw new Error('Escribe el pendiente del viaje.');
  const ts = ahora.toISOString();
  return {
    id: opciones.id || createId(),
    texto,
    hecho: Boolean(input.hecho),
    creadoEn: ts,
    actualizadoEn: ts,
  };
}

export function resumenViaje(viaje) {
  const items = viaje || [];
  const hechos = items.filter((i) => i.hecho).length;
  return {
    total: items.length,
    hechos,
    porcentaje: items.length ? Math.round((hechos / items.length) * 100) : 0,
  };
}

// ---------------------------------------------------------------------------
// Vuelos de referencia y cotizaciones (capturas para comparar precios)
// ---------------------------------------------------------------------------

/**
 * Vuelos de referencia capturados el 28-dic-2026 (2 pasajeros, sep-oct 2027).
 * Las imágenes viven como archivos estáticos en `vuelos/` (no ocupan espacio
 * en el documento de la nube). importes en centavos.
 */
export const VUELOS_REFERENCIA = {
  capturadoEn: '2026-12-28',
  total: 4976000, // $12,391 + $37,369
  items: [
    {
      id: 'ref-gdl-lax',
      ambito: 'gdl-lax',
      titulo: 'GDL ⇄ LAX · Volaris',
      descripcion: '2 pasajeros · 18 sep–1 oct 2027 · directo',
      monto: 1239100,
      imagenArchivo: 'vuelos/gdl-lax-volaris-2pax.png',
    },
    {
      id: 'ref-lax-nrt',
      ambito: 'lax-nrt',
      titulo: 'LAX ⇄ NRT · ZIPAIR / Singapore',
      descripcion: '2 pasajeros · 19 sep–1 oct 2027 · directo',
      monto: 3736900,
      imagenArchivo: 'vuelos/lax-nrt-zipair-singapore-2pax.png',
    },
  ],
};

/**
 * Ámbitos que se pueden cotizar y contra qué monto de referencia se comparan.
 */
export const AMBITOS_VUELO = [
  { id: 'total', nombre: 'Vuelos completos (2 pax)', montoReferencia: 4976000 },
  { id: 'gdl-lax', nombre: 'GDL ⇄ LAX · Volaris (2 pax)', montoReferencia: 1239100 },
  { id: 'lax-nrt', nombre: 'LAX ⇄ NRT · ZIPAIR / Singapore (2 pax)', montoReferencia: 3736900 },
];

/**
 * Crea una cotización de vuelo nueva para compararla contra la referencia y
 * las cotizaciones anteriores del mismo ámbito. La imagen es opcional y, si
 * viene, debe ser un data URL de imagen (la app la comprime antes de guardar).
 */
export function crearCotizacionVuelo(input, opciones = {}) {
  const ahora = opciones.ahora || new Date();
  const hoy = opciones.hoy || hoyLocal(ahora);
  const ambito = input.ambito || 'total';
  if (!AMBITOS_VUELO.some((a) => a.id === ambito)) {
    throw new Error('El tipo de cotización no es válido.');
  }

  const monto = input.monto;
  if (!monto || monto <= 0) throw new Error('El monto debe ser mayor a 0.');
  if (!Number.isInteger(monto)) throw new Error('El monto no es válido.');
  if (monto > MAX_CENTAVOS) throw new Error('El monto excede el máximo permitido.');

  const fecha = input.fecha;
  if (!FECHA_ISO.test(fecha || '')) throw new Error('La fecha es obligatoria.');
  if (fecha > hoy) throw new Error('La fecha no puede estar en el futuro.');

  let imagen = '';
  if (input.imagen !== undefined && input.imagen !== null && input.imagen !== '') {
    if (typeof input.imagen !== 'string' || !/^data:image\/(png|jpe?g|webp);base64,/i.test(input.imagen)) {
      throw new Error('La imagen no es válida.');
    }
    imagen = input.imagen;
  }

  const ts = ahora.toISOString();
  return {
    id: opciones.id || createId(),
    ambito,
    monto,
    fecha,
    fechaViaje: String(input.fechaViaje || '').trim(),
    aerolinea: String(input.aerolinea || '').trim(),
    nota: String(input.nota || '').trim(),
    imagen,
    creadoEn: ts,
    actualizadoEn: ts,
  };
}

/**
 * Analiza las cotizaciones ordenadas de más antigua a más reciente y calcula:
 * - referenciaMonto, diffReferencia y porcentajeReferencia (contra el vuelo de
 *   referencia del mismo ámbito),
 * - anteriorId, anteriorMonto, diffAnterior y porcentajeAnterior (contra la
 *   cotización anterior del mismo ámbito, si existe),
 * - direccionReferencia / direccionAnterior: 'baja' | 'sube' | 'igual'
 *   (un precio menor es 'baja': buena noticia; mayor es 'sube').
 */
export function analizarCotizacionesVuelo(cotizaciones) {
  const refs = new Map(AMBITOS_VUELO.map((a) => [a.id, a.montoReferencia]));
  const ordenadas = [...(cotizaciones || [])]
    .filter((c) => c && typeof c.monto === 'number' && c.monto > 0)
    .sort((a, b) => {
      const porFecha = compararFechas(a.fecha || '', b.fecha || '');
      if (porFecha !== 0) return porFecha;
      return (a.creadoEn || '').localeCompare(b.creadoEn || '');
    });

  const ultimaPorAmbito = new Map();
  return ordenadas.map((cot) => {
    const ambito = refs.has(cot.ambito) ? cot.ambito : 'total';
    const ref = refs.get(ambito);
    const anterior = ultimaPorAmbito.get(ambito) || null;
    const diffReferencia = cot.monto - ref;
    const porcentajeReferencia = ref > 0
      ? Math.round((diffReferencia / ref) * 1000) / 10
      : null;
    const diffAnterior = anterior ? cot.monto - anterior.monto : null;
    const porcentajeAnterior = anterior && anterior.monto > 0
      ? Math.round((diffAnterior / anterior.monto) * 1000) / 10
      : null;
    const direccion = (diff) => (diff === null ? null : diff < 0 ? 'baja' : diff > 0 ? 'sube' : 'igual');

    const analizada = {
      ...cot,
      ambito,
      referenciaMonto: ref,
      diffReferencia,
      porcentajeReferencia,
      direccionReferencia: direccion(diffReferencia),
      anteriorId: anterior ? anterior.id : null,
      anteriorMonto: anterior ? anterior.monto : null,
      diffAnterior,
      porcentajeAnterior,
      direccionAnterior: direccion(diffAnterior),
    };
    ultimaPorAmbito.set(ambito, cot);
    return analizada;
  });
}

/**
 * Serializa un valor con las llaves de objeto ordenadas alfabéticamente.
 * Postgres jsonb no conserva el orden de las llaves, así que dos documentos
 * idénticos pueden llegar con distinto orden; esta forma canónica permite
 * compararlos y usarlos como huella sin falsos cambios ni conflictos.
 */
export function jsonCanonico(valor) {
  if (valor === null || typeof valor !== 'object') return JSON.stringify(valor === undefined ? null : valor);
  if (Array.isArray(valor)) {
    return '[' + valor.map((v) => jsonCanonico(v === undefined ? null : v)).join(',') + ']';
  }
  const llaves = Object.keys(valor).filter((k) => valor[k] !== undefined).sort();
  return '{' + llaves.map((k) => JSON.stringify(k) + ':' + jsonCanonico(valor[k])).join(',') + '}';
}

/**
 * Compara dos documentos (o registros) ignorando el orden de las llaves.
 */
export function documentosIguales(a, b) {
  return jsonCanonico(a) === jsonCanonico(b);
}

/**
 * Fusiona dos documentos Clara (local y nube) para la sincronización:
 * - Si uno tiene `reemplazadoEn` más reciente, ese documento gana completo
 *   (un «reemplazar todo» intencional no resucita datos viejos).
 * - Los arreglos se fusionan por id; gana el `actualizadoEn` más reciente.
 * - Los borrados viajan como `eliminados` (tombstones) y ganan si son
 *   posteriores al registro.
 * - Presupuestos, configuración y plan se resuelven por su marca de tiempo.
 */
export function fusionarDocumentos(local, remoto) {
  const l = migrar(local);
  const r = migrar(remoto);

  const reemplazoL = l.reemplazadoEn || '';
  const reemplazoR = r.reemplazadoEn || '';
  if (reemplazoL !== reemplazoR) {
    return reemplazoL > reemplazoR ? l : r;
  }

  const doc = crearDatosVacios(l.configuracion?.moneda || r.configuracion?.moneda || 'MXN');

  // Configuración: gana la que tenga actualizadoEn más reciente.
  const cfgL = l.configuracion || {};
  const cfgR = r.configuracion || {};
  doc.configuracion = { ...((cfgR.actualizadoEn || '') > (cfgL.actualizadoEn || '') ? cfgR : cfgL) };

  // Presupuestos: gana el documento con presupuestosActualizadoEn más reciente.
  if ((r.presupuestosActualizadoEn || '') > (l.presupuestosActualizadoEn || '')) {
    doc.presupuestos = { ...r.presupuestos };
    doc.presupuestosActualizadoEn = r.presupuestosActualizadoEn;
  } else {
    doc.presupuestos = { ...l.presupuestos };
    doc.presupuestosActualizadoEn = l.presupuestosActualizadoEn || '';
  }

  // Plan: documento completo con actualizadoEn más reciente.
  const planL = l.plan;
  const planR = r.plan;
  if (!planR) doc.plan = planL;
  else if (!planL) doc.plan = planR;
  else doc.plan = (planR.actualizadoEn || '') > (planL.actualizadoEn || '') ? planR : planL;

  // Tumbas: unión por (tipo, id) con la fecha más reciente.
  const tumbas = new Map();
  for (const e of [...(l.eliminados || []), ...(r.eliminados || [])]) {
    if (!e || !e.id || !e.tipo) continue;
    const clave = `${e.tipo}:${e.id}`;
    if (!tumbas.has(clave) || (e.eliminadoEn || '') > (tumbas.get(clave).eliminadoEn || '')) {
      tumbas.set(clave, e);
    }
  }
  doc.eliminados = [...tumbas.values()];

  const colecciones = [
    ['ingresos', 'ingreso', true],
    ['egresos', 'egreso', true],
    ['pendientes', 'pendiente', true],
    ['reglasRecurrentes', 'regla', true],
    ['fondos', 'fondo', true],
    ['fondoMovimientos', 'fondoMovimiento', true],
    ['cotizacionesVuelo', 'cotizacionVuelo', true],
    ['medidas', 'medida', true],
    ['viaje', 'viaje', true],
    ['categoriasIngresos', 'categoriaIngreso', false],
    ['categoriasEgresos', 'categoriaEgreso', false],
  ];

  for (const [campo, tipo, admiteTumba] of colecciones) {
    const mapa = new Map();
    for (const item of [...(l[campo] || []), ...(r[campo] || [])]) {
      if (!item || !item.id) continue;
      const existente = mapa.get(item.id);
      const sItem = item.actualizadoEn || '';
      const sExistente = existente ? (existente.actualizadoEn || '') : '';
      if (!existente || sItem > sExistente || (sItem === sExistente && jsonCanonico(item) > jsonCanonico(existente))) {
        mapa.set(item.id, item);
      }
    }
    doc[campo] = [...mapa.values()].filter((item) => {
      if (!admiteTumba) return true;
      const tumba = tumbas.get(`${tipo}:${item.id}`);
      if (!tumba) return true;
      const sello = item.actualizadoEn || item.creadoEn || '';
      return sello > (tumba.eliminadoEn || '');
    });
  }

  // Orden determinista por id para que dos dispositivos produzcan el mismo JSON
  // al fusionar lo mismo y la sincronización no entre en ping-pong.
  for (const [campo] of colecciones) {
    doc[campo].sort((a, b) => String(a.id).localeCompare(String(b.id)));
  }
  doc.eliminados.sort((a, b) => {
    const ka = `${a.tipo}:${a.id}`;
    const kb = `${b.tipo}:${b.id}`;
    return ka.localeCompare(kb) || String(a.eliminadoEn || '').localeCompare(String(b.eliminadoEn || ''));
  });

  asegurarOtros(doc.categoriasIngresos, 'cat-ing-otros', CATEGORIAS_INGRESOS_DEFAULT);
  asegurarOtros(doc.categoriasEgresos, 'cat-egr-otros', CATEGORIAS_EGRESOS_DEFAULT);
  doc.reemplazadoEn = reemplazoL || '';
  doc.version = VERSION_ESQUEMA;
  return doc;
}

function huellaCorta(texto) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    hash ^= texto.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/**
 * Fusión de TRES VÍAS para la nube (base = última copia sincronizada).
 * - Si solo un lado cambió un registro, gana ese lado.
 * - Si ambos cambiaron el MISMO registro de forma distinta, no se pierde
 *   ninguno: gana uno de forma determinista por id y el otro se conserva como
 *   copia con id `<id>-conflicto-<huella>` y `conflicto: true`.
 * - Edición contra borrado simultáneos: se conserva la edición marcada con
 *   `conflicto: true` (no se pierde dinero ni datos).
 * - Sin base (primera sincronización) cae al merge por registro existente.
 * - Presupuestos, configuración y plan: gana la marca de tiempo más reciente.
 */
export function fusionarDocumentos3(local, remoto, base = null) {
  const l = migrar(local);
  const r = migrar(remoto);
  const baseDoc = base ? migrar(base) : null;

  const reemplazoL = l.reemplazadoEn || '';
  const reemplazoR = r.reemplazadoEn || '';
  if (reemplazoL !== reemplazoR) {
    return reemplazoL > reemplazoR ? l : r;
  }
  if (!baseDoc) return fusionarDocumentos(l, r);

  const doc = crearDatosVacios(l.configuracion?.moneda || r.configuracion?.moneda || 'MXN');

  const cfgL = l.configuracion || {};
  const cfgR = r.configuracion || {};
  doc.configuracion = { ...((cfgR.actualizadoEn || '') > (cfgL.actualizadoEn || '') ? cfgR : cfgL) };

  if ((r.presupuestosActualizadoEn || '') > (l.presupuestosActualizadoEn || '')) {
    doc.presupuestos = { ...r.presupuestos };
    doc.presupuestosActualizadoEn = r.presupuestosActualizadoEn;
  } else {
    doc.presupuestos = { ...l.presupuestos };
    doc.presupuestosActualizadoEn = l.presupuestosActualizadoEn || '';
  }

  const planL = l.plan;
  const planR = r.plan;
  if (!planR) doc.plan = planL;
  else if (!planL) doc.plan = planR;
  else doc.plan = (planR.actualizadoEn || '') > (planL.actualizadoEn || '') ? planR : planL;

  // Tumbas (unión de los tres documentos por tipo:id, la más reciente)
  const tumbas = new Map();
  for (const e of [...(l.eliminados || []), ...(r.eliminados || []), ...(baseDoc.eliminados || [])]) {
    if (!e || !e.id || !e.tipo) continue;
    const clave = `${e.tipo}:${e.id}`;
    if (!tumbas.has(clave) || (e.eliminadoEn || '') > (tumbas.get(clave).eliminadoEn || '')) {
      tumbas.set(clave, e);
    }
  }

  const colecciones = [
    ['ingresos', 'ingreso', true],
    ['egresos', 'egreso', true],
    ['pendientes', 'pendiente', true],
    ['reglasRecurrentes', 'regla', true],
    ['fondos', 'fondo', true],
    ['fondoMovimientos', 'fondoMovimiento', true],
    ['cotizacionesVuelo', 'cotizacionVuelo', true],
    ['medidas', 'medida', true],
    ['viaje', 'viaje', true],
    ['categoriasIngresos', 'categoriaIngreso', false],
    ['categoriasEgresos', 'categoriaEgreso', false],
  ];

  const igual = (a, b) => documentosIguales(a === undefined ? null : a, b === undefined ? null : b);
  const sello = (x) => (x ? (x.actualizadoEn || x.creadoEn || '') : '');
  const canon = (x) => jsonCanonico(x);
  // Gana el sello más reciente; si empatan, el JSON canónico mayor.
  // Es determinista para que los dos teléfonos lleguen al mismo resultado.
  const ganador = (a, b) => {
    const sa = sello(a);
    const sb = sello(b);
    if (sa !== sb) return sa > sb ? a : b;
    return canon(a) >= canon(b) ? a : b;
  };

  for (const [campo, tipo, admiteTumba] of colecciones) {
    const mapL = new Map((l[campo] || []).filter((x) => x && x.id).map((x) => [x.id, x]));
    const mapR = new Map((r[campo] || []).filter((x) => x && x.id).map((x) => [x.id, x]));
    const mapB = new Map((baseDoc[campo] || []).filter((x) => x && x.id).map((x) => [x.id, x]));
    const ids = new Set([...mapL.keys(), ...mapR.keys(), ...mapB.keys()]);
    const resultado = new Map();
    const revividos = new Set();

    for (const id of ids) {
      const L = mapL.get(id);
      const R = mapR.get(id);
      const B = mapB.get(id);

      if (igual(L, R)) {
        if (L) resultado.set(id, L);
        continue;
      }
      const lCambio = !igual(L, B);
      const rCambio = !igual(R, B);

      if (lCambio && !rCambio) {
        if (L) resultado.set(id, L);
        continue;
      }
      if (!lCambio && rCambio) {
        if (R) resultado.set(id, R);
        continue;
      }
      if (!lCambio && !rCambio) {
        if (L) resultado.set(id, L);
        continue;
      }

      // Ambos cambiaron de forma distinta
      if (L && R) {
        const win = ganador(L, R);
        const lose = win === L ? R : L;
        resultado.set(id, win);
        const copia = JSON.parse(JSON.stringify(lose));
        copia.id = `${id}-conflicto-${huellaCorta(canon(lose))}`;
        copia.conflicto = true;
        copia.conflictoDe = id;
        resultado.set(copia.id, copia);
      } else {
        // Edición contra borrado: se conserva la edición, marcada como conflicto.
        const editado = L || R;
        resultado.set(id, { ...editado, conflicto: true, conflictoDe: id });
        revividos.add(id);
      }
    }

    doc[campo] = [...resultado.values()].filter((item) => {
      if (!admiteTumba) return true;
      if (revividos.has(item.id)) return true;
      const tumba = tumbas.get(`${tipo}:${item.id}`);
      if (!tumba) return true;
      return sello(item) > (tumba.eliminadoEn || '');
    }).sort((a, b) => String(a.id).localeCompare(String(b.id)));
  }

  doc.eliminados = [...tumbas.values()].sort((a, b) => {
    const ka = `${a.tipo}:${a.id}`;
    const kb = `${b.tipo}:${b.id}`;
    return ka.localeCompare(kb) || String(a.eliminadoEn || '').localeCompare(String(b.eliminadoEn || ''));
  });

  asegurarOtros(doc.categoriasIngresos, 'cat-ing-otros', CATEGORIAS_INGRESOS_DEFAULT);
  asegurarOtros(doc.categoriasEgresos, 'cat-egr-otros', CATEGORIAS_EGRESOS_DEFAULT);
  doc.reemplazadoEn = reemplazoL || '';
  doc.version = VERSION_ESQUEMA;
  return doc;
}

// ---------------------------------------------------------------------------
// Categorías (sección 7)
// ---------------------------------------------------------------------------

/**
 * Valida que una categoría con ese nombre no exista ya (case-insensitive).
 */
export function nombreCategoriaDuplicado(categorias, nombre, excluirId) {
  const nombreLower = nombre.toLowerCase();
  return categorias.some(
    (c) => c.nombre.toLowerCase() === nombreLower && c.id !== excluirId
  );
}

/**
 * Elimina una categoría y reasigna sus movimientos a "Otros".
 * Retorna los datos actualizados.
 */
export function eliminarCategoria(datos, categoriaId, tipo) {
  const esIngreso = tipo === 'ingresos';
  const categorias = esIngreso ? [...datos.categoriasIngresos] : [...datos.categoriasEgresos];
  const otrosId = idOtros(tipo);

  // No eliminar "Otros"
  if (categoriaId === otrosId) {
    throw new Error('No se puede eliminar la categoría "Otros".');
  }

  const cat = categorias.find((c) => c.id === categoriaId);
  if (!cat) {
    throw new Error('Categoría no encontrada.');
  }

  // Si un fondo de ahorro usa esta categoría, no se puede eliminar:
  // el fondo dejaría de tener sentido o sumaría egresos ajenos.
  if (!esIngreso && (datos.fondos || []).some((f) => f.categoriaId === categoriaId)) {
    throw new Error('No se puede eliminar: hay un fondo vinculado a esta categoría.');
  }

  // No eliminar categorías del sistema (excepto si no es "Otros" pero es sistema)
  // Según DECISIONES: "Otros" es sistema: true y no se puede eliminar.
  // Otras categorías sistema sí se pueden eliminar? No, solo "Otros" tiene esa restricción explícita.
  // Pero la regla dice: sistema: true = no eliminable. Sin embargo, todas las predeterminadas de egresos son sistema: true.
  // Releamos: "La categoría 'Otros' es sistema: true: no se puede eliminar".
  // Las demás categorías predeterminadas también son sistema: true en egresos, pero el usuario puede eliminarlas.
  // La restricción es solo para "Otros". Las demás sistema: true se pueden eliminar.

  // Contar movimientos afectados
  let movimientosContados = 0;
  if (esIngreso) {
    movimientosContados = datos.ingresos.filter((i) => i.categoriaId === categoriaId).length;
  } else {
    movimientosContados = datos.egresos.filter((e) => e.categoriaId === categoriaId).length;
  }

  // Reasignar ingresos
  let ingresos = datos.ingresos;
  if (esIngreso) {
    ingresos = datos.ingresos.map((i) =>
      i.categoriaId === categoriaId ? { ...i, categoriaId: otrosId } : i
    );
  }

  // Reasignar egresos
  let egresos = datos.egresos;
  if (!esIngreso) {
    egresos = datos.egresos.map((e) =>
      e.categoriaId === categoriaId ? { ...e, categoriaId: otrosId } : e
    );
  }

  // Reasignar reglas recurrentes
  const reglasRecurrentes = datos.reglasRecurrentes.map((r) =>
    r.categoriaId === categoriaId ? { ...r, categoriaId: otrosId } : r
  );

  // Eliminar presupuesto
  const presupuestos = { ...datos.presupuestos };
  delete presupuestos[categoriaId];

  // Eliminar categoría
  const nuevasCategorias = categorias.filter((c) => c.id !== categoriaId);

  return {
    ...datos,
    categoriasIngresos: esIngreso ? nuevasCategorias : datos.categoriasIngresos,
    categoriasEgresos: esIngreso ? datos.categoriasEgresos : nuevasCategorias,
    ingresos,
    egresos,
    reglasRecurrentes,
    presupuestos,
    movimientosContados,
  };
}

// ---------------------------------------------------------------------------
// Exportar / Importar (sección 12)
// ---------------------------------------------------------------------------

/**
 * Serializa datos para exportar como JSON (formato antiguo, sin sobre).
 */
export function serializarRespaldo(datos) {
  return JSON.stringify(datos, null, 2);
}

/**
 * Detecta si el archivo es un sobre verificable o un respaldo antiguo.
 * Devuelve { valido, datos, sobre, legado }.
 */
export function desempaquetarRespaldo(content) {
  let parsed;
  try {
    parsed = JSON.parse(content);
  } catch {
    return { valido: false, error: 'El archivo no contiene JSON válido.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { valido: false, error: 'El archivo no tiene la estructura esperada.' };
  }

  if (parsed.formato === 'clara-respaldo') {
    if (!parsed.datos || typeof parsed.datos !== 'object') {
      return { valido: false, error: 'El respaldo no incluye los datos.' };
    }
    return { valido: true, datos: parsed.datos, sobre: parsed, legado: false };
  }

  return { valido: true, datos: parsed, sobre: null, legado: true };
}

/**
 * Valida la forma de un movimiento directo de fondo.
 * Devuelve un mensaje de error o null si es válido.
 */
function validarMovimientoFondo(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) {
    return 'Un movimiento de fondo no tiene una estructura válida.';
  }
  if (m.tipo !== 'abono' && m.tipo !== 'retiro') {
    return 'Un movimiento de fondo tiene un tipo inválido (debe ser abono o retiro).';
  }
  if (typeof m.fondoId !== 'string' || !m.fondoId) {
    return 'Un movimiento de fondo no indica a qué fondo pertenece.';
  }
  if (typeof m.monto !== 'number' || m.monto <= 0 || !Number.isInteger(m.monto)) {
    return 'Un movimiento de fondo tiene un monto inválido.';
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(m.fecha || '')) {
    return 'Un movimiento de fondo tiene una fecha inválida.';
  }
  return null;
}

/**
 * Valida la forma de una cotización de vuelo. Devuelve mensaje de error o null.
 */
function validarCotizacionVuelo(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) {
    return 'Una cotización de vuelo no tiene una estructura válida.';
  }
  if (!AMBITOS_VUELO.some((a) => a.id === c.ambito)) {
    return 'Una cotización de vuelo tiene un tipo inválido.';
  }
  if (typeof c.monto !== 'number' || c.monto <= 0 || !Number.isInteger(c.monto)) {
    return 'Una cotización de vuelo tiene un monto inválido.';
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(c.fecha || '')) {
    return 'Una cotización de vuelo tiene una fecha inválida.';
  }
  if (c.imagen !== undefined && c.imagen !== null && typeof c.imagen !== 'string') {
    return 'La imagen de una cotización de vuelo no es válida.';
  }
  if (c.imagen && !/^data:image\/(png|jpe?g|webp);base64,/i.test(c.imagen)) {
    return 'La imagen de una cotización de vuelo no es válida.';
  }
  return null;
}

/**
 * Valida un archivo de respaldo importado.
 * Retorna { valido: true, datos, sobre, legado } o { valido: false, error }.
 */
export function validarRespaldo(content) {
  const des = desempaquetarRespaldo(content);
  if (!des.valido) return des;

  const datos = des.datos;

  if (typeof datos.version !== 'number') {
    return { valido: false, error: 'El archivo no tiene una versión válida.' };
  }

  // Validar arrays
  const camposArray = ['categoriasIngresos', 'categoriasEgresos', 'ingresos', 'egresos', 'pendientes', 'reglasRecurrentes', 'fondos', 'fondoMovimientos', 'cotizacionesVuelo', 'medidas', 'viaje', 'eliminados'];
  for (const campo of camposArray) {
    if (datos[campo] !== undefined && !Array.isArray(datos[campo])) {
      return { valido: false, error: `El campo "${campo}" debe ser una lista.` };
    }
  }
  if (datos.plan !== undefined && datos.plan !== null && (typeof datos.plan !== 'object' || Array.isArray(datos.plan))) {
    return { valido: false, error: 'El campo "plan" debe ser un objeto o null.' };
  }

  // Validar fondos (si vienen)
  for (const fondo of datos.fondos || []) {
    if (!fondo || typeof fondo !== 'object' || typeof fondo.nombre !== 'string' || !fondo.nombre.trim()) {
      return { valido: false, error: 'Un fondo no tiene un nombre válido.' };
    }
    if (!Number.isInteger(fondo.objetivo) || fondo.objetivo <= 0) {
      return { valido: false, error: `Un fondo tiene un objetivo inválido: ${fondo.objetivo}` };
    }
    if (fondo.saldoInicial !== undefined && (!Number.isInteger(fondo.saldoInicial) || fondo.saldoInicial < 0)) {
      return { valido: false, error: 'Un fondo tiene un saldo inicial inválido.' };
    }
  }

  // Validar movimientos directos de fondos (abonos/retiros), si vienen
  for (const mov of datos.fondoMovimientos || []) {
    const error = validarMovimientoFondo(mov);
    if (error) return { valido: false, error };
  }

  // Validar cotizaciones de vuelos, si vienen
  for (const cot of datos.cotizacionesVuelo || []) {
    const error = validarCotizacionVuelo(cot);
    if (error) return { valido: false, error };
  }

  // Validar montos enteros positivos
  for (const ingreso of datos.ingresos || []) {
    if (typeof ingreso.monto !== 'number' || ingreso.monto <= 0 || !Number.isInteger(ingreso.monto)) {
      return { valido: false, error: `Un ingreso tiene un monto inválido: ${ingreso.monto}` };
    }
  }
  for (const egreso of datos.egresos || []) {
    if (typeof egreso.monto !== 'number' || egreso.monto <= 0 || !Number.isInteger(egreso.monto)) {
      return { valido: false, error: `Un egreso tiene un monto inválido: ${egreso.monto}` };
    }
  }

  // Validar fechas YYYY-MM-DD
  const fechaPattern = /^\d{4}-\d{2}-\d{2}$/;
  for (const ingreso of datos.ingresos || []) {
    if (ingreso.fecha && !fechaPattern.test(ingreso.fecha)) {
      return { valido: false, error: `Un ingreso tiene una fecha inválida: ${ingreso.fecha}` };
    }
  }
  for (const egreso of datos.egresos || []) {
    if (egreso.fecha && !fechaPattern.test(egreso.fecha)) {
      return { valido: false, error: `Un egreso tiene una fecha inválida: ${egreso.fecha}` };
    }
  }

  return { valido: true, datos, sobre: des.sobre, legado: des.legado };
}

/**
 * Calcula la huella de un texto. Usa SHA-256 si el navegador lo permite y
 * cae a FNV-1a cuando no hay crypto.subtle (contextos sin HTTPS).
 */
export async function calcularChecksum(texto, algoritmoPreferido = null) {
  const puedeSha = Boolean(globalThis.crypto?.subtle);

  if (algoritmoPreferido === 'FNV-1a' || (!puedeSha && algoritmoPreferido !== 'SHA-256')) {
    let hash = 0x811c9dc5;
    for (let i = 0; i < texto.length; i++) {
      hash ^= texto.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return { algoritmo: 'FNV-1a', valor: hash.toString(16).padStart(8, '0') };
  }

  if (algoritmoPreferido === 'SHA-256' && !puedeSha) return null;

  const bytes = new TextEncoder().encode(texto);
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  const valor = Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return { algoritmo: 'SHA-256', valor };
}

/**
 * Empaqueta los datos con huella, fecha y conteos. Devuelve { sobre, json }.
 */
export async function empaquetarRespaldo(datos, opciones = {}) {
  const exportadoEn = opciones.exportadoEn || new Date().toISOString();
  const registros = contarRegistros(datos);
  const checksum = await calcularChecksum(JSON.stringify(datos));
  const sobre = {
    formato: 'clara-respaldo',
    formatoVersion: 1,
    exportadoEn,
    registros,
    checksum,
    datos,
  };
  return { sobre, json: JSON.stringify(sobre, null, 2), checksum, registros };
}

/**
 * Valida el archivo y comprueba su huella y conteos.
 * Un respaldo antiguo se acepta como no verificado.
 */
export async function verificarIntegridadRespaldo(content) {
  const base = validarRespaldo(content);
  if (!base.valido) return base;

  if (!base.sobre) {
    return { valido: true, verificado: false, motivo: 'sin-firma', datos: base.datos };
  }

  const sobre = base.sobre;
  const declarado = sobre.checksum;
  if (!declarado || typeof declarado.valor !== 'string') {
    return { valido: true, verificado: false, motivo: 'sin-firma', datos: base.datos, sobre };
  }

  const calculado = await calcularChecksum(JSON.stringify(base.datos), declarado.algoritmo);
  if (!calculado) {
    return { valido: true, verificado: false, motivo: 'sin-crypto', datos: base.datos, sobre };
  }

  if (calculado.algoritmo !== declarado.algoritmo || calculado.valor !== declarado.valor) {
    return { valido: false, error: 'La copia está incompleta o fue alterada.' };
  }

  const conteo = contarRegistros(base.datos);
  const esperado = sobre.registros || {};
  for (const clave of ['ingresos', 'egresos', 'pendientes', 'reglas']) {
    if ((esperado[clave] || 0) !== conteo[clave]) {
      return { valido: false, error: 'Los conteos del respaldo no coinciden.' };
    }
  }

  return { valido: true, verificado: true, datos: base.datos, sobre };
}

/**
 * Fusiona datos importados con los datos actuales.
 * Por id: si no existe se agrega, si existe gana el actualizadoEn más reciente.
 * Retorna { datos: fusionados, resumen: { agregados, actualizados, sinCambios } }.
 */
export function fusionarDatos(actuales, importados) {
  const idSet = (arr) => new Map(arr.map((item) => [item.id, item]));

  const ingresosActuales = idSet(actuales.ingresos || []);
  const egresosActuales = idSet(actuales.egresos || []);
  const pendientesActuales = idSet(actuales.pendientes || []);
  const reglasActuales = idSet(actuales.reglasRecurrentes || []);
  const fondosActuales = idSet(actuales.fondos || []);
  const fondoMovimientosActuales = idSet(actuales.fondoMovimientos || []);
  const cotizacionesVueloActuales = idSet(actuales.cotizacionesVuelo || []);
  const categoriasIngresosActuales = idSet(actuales.categoriasIngresos || []);
  const categoriasEgresosActuales = idSet(actuales.categoriasEgresos || []);

  let agregados = 0;
  let actualizados = 0;
  let sinCambios = 0;

  function fusionarMapa(mapaActual, itemsImportados) {
    const fusionados = [...mapaActual.values()];
    const idsFusionados = new Set(mapaActual.keys());

    for (const item of itemsImportados) {
      if (!idsFusionados.has(item.id)) {
        fusionados.push(item);
        idsFusionados.add(item.id);
        agregados++;
      } else {
        const existente = mapaActual.get(item.id);
        if ((item.actualizadoEn || '') > (existente.actualizadoEn || '')) {
          const idx = fusionados.findIndex((f) => f.id === item.id);
          if (idx !== -1) fusionados[idx] = item;
          actualizados++;
        } else {
          sinCambios++;
        }
      }
    }

    return fusionados;
  }

  const nuevosIngresos = fusionarMapa(ingresosActuales, importados.ingresos || []);
  const nuevosEgresos = fusionarMapa(egresosActuales, importados.egresos || []);
  const nuevosPendientes = fusionarMapa(pendientesActuales, importados.pendientes || []);
  const nuevasReglas = fusionarMapa(reglasActuales, importados.reglasRecurrentes || []);
  const nuevosFondos = fusionarMapa(fondosActuales, importados.fondos || []);
  const nuevosFondoMovimientos = fusionarMapa(fondoMovimientosActuales, importados.fondoMovimientos || []);
  const nuevasCotizacionesVuelo = fusionarMapa(cotizacionesVueloActuales, importados.cotizacionesVuelo || []);
  const nuevasMedidas = fusionarMapa(idSet(actuales.medidas || []), importados.medidas || []);
  const nuevoViaje = fusionarMapa(idSet(actuales.viaje || []), importados.viaje || []);
  const nuevasCatsIngresos = fusionarMapa(categoriasIngresosActuales, importados.categoriasIngresos || []);
  const nuevasCatsEgresos = fusionarMapa(categoriasEgresosActuales, importados.categoriasEgresos || []);

  // Plan: gana el más reciente si ambos existen
  let plan = actuales.plan || null;
  if (importados.plan && (!plan || (importados.plan.actualizadoEn || '') > (plan.actualizadoEn || ''))) {
    plan = importados.plan;
  }

  // Presupuestos y configuración se conservan del actual
  const fusionados = {
    ...actuales,
    ingresos: nuevosIngresos,
    egresos: nuevosEgresos,
    pendientes: nuevosPendientes,
    reglasRecurrentes: nuevasReglas,
    fondos: nuevosFondos,
    fondoMovimientos: nuevosFondoMovimientos,
    cotizacionesVuelo: nuevasCotizacionesVuelo,
    medidas: nuevasMedidas,
    viaje: nuevoViaje,
    plan,
    categoriasIngresos: nuevasCatsIngresos,
    categoriasEgresos: nuevasCatsEgresos,
  };

  return {
    datos: fusionados,
    resumen: { agregados, actualizados, sinCambios },
  };
}

// ---------------------------------------------------------------------------
// Monedas disponibles (sección 10)
// ---------------------------------------------------------------------------

export const MONEDAS_DISPONIBLES = [
  { codigo: 'MXN', nombre: 'Peso mexicano', simbolo: '$' },
  { codigo: 'USD', nombre: 'Dólar estadounidense', simbolo: '$' },
  { codigo: 'EUR', nombre: 'Euro', simbolo: '€' },
  { codigo: 'COP', nombre: 'Peso colombiano', simbolo: '$' },
  { codigo: 'ARS', nombre: 'Peso argentino', simbolo: '$' },
  { codigo: 'CLP', nombre: 'Peso chileno', simbolo: '$' },
  { codigo: 'PEN', nombre: 'Sol peruano', simbolo: 'S/' },
];

/**
 * Devuelve la moneda por código.
 */
export function monedaPorCodigo(codigo) {
  return MONEDAS_DISPONIBLES.find((m) => m.codigo === codigo) || MONEDAS_DISPONIBLES[0];
}

// ---------------------------------------------------------------------------
// Navegación de meses
// ---------------------------------------------------------------------------

/**
 * Mes anterior a YYYY-MM.
 */
export function mesAnterior(yearMonth) {
  const [year, month] = yearMonth.split('-').map(Number);
  const m = month === 1 ? 12 : month - 1;
  const y = month === 1 ? year - 1 : year;
  return `${y}-${String(m).padStart(2, '0')}`;
}

/**
 * Mes siguiente a YYYY-MM.
 */
export function mesSiguiente(yearMonth) {
  const [year, month] = yearMonth.split('-').map(Number);
  const m = month === 12 ? 1 : month + 1;
  const y = month === 12 ? year + 1 : year;
  return `${y}-${String(m).padStart(2, '0')}`;
}

/**
 * Nombre legible de un mes YYYY-MM.
 * Ejemplo: "Noviembre 2026"
 */
export function nombreMes(yearMonth) {
  const [year, month] = yearMonth.split('-').map(Number);
  const d = new Date(year, month - 1, 1);
  return d.toLocaleDateString('es', { month: 'long', year: 'numeric' });
}

/**
 * Indica si conviene recordar un respaldo. Sin fecha, siempre.
 */
export function necesitaRespaldo(ultimoISO, ahora = new Date(), dias = 14) {
  if (!ultimoISO) return true;
  const ultimo = new Date(ultimoISO);
  if (Number.isNaN(ultimo.getTime())) return true;
  return (ahora.getTime() - ultimo.getTime()) >= dias * 24 * 60 * 60 * 1000;
}

// ---------------------------------------------------------------------------
// Integridad de los datos guardados
// ---------------------------------------------------------------------------

/**
 * Indica si el documento viene de una versión más nueva que esta build.
 */
export function esVersionFutura(datos) {
  return Boolean(datos) && typeof datos.version === 'number' && datos.version > VERSION_ESQUEMA;
}

/**
 * Valida el documento vivo (no un archivo importado): exige configuración y
 * colecciones con la forma esperada. Devuelve { valido, error }.
 */
export function validarDatosGuardados(datos) {
  if (!datos || typeof datos !== 'object' || Array.isArray(datos)) {
    return { valido: false, error: 'El documento no tiene la estructura esperada.' };
  }
  if (!Number.isInteger(datos.version) || datos.version < 0) {
    return { valido: false, error: 'El documento no tiene una versión válida.' };
  }
  if (!datos.configuracion || typeof datos.configuracion !== 'object' || Array.isArray(datos.configuracion)) {
    return { valido: false, error: 'Falta la configuración del documento.' };
  }
  if (typeof datos.configuracion.moneda !== 'string' || !datos.configuracion.moneda) {
    return { valido: false, error: 'Falta la moneda del documento.' };
  }
  if (datos.presupuestos !== undefined && (
    !datos.presupuestos || typeof datos.presupuestos !== 'object' || Array.isArray(datos.presupuestos)
  )) {
    return { valido: false, error: 'Los presupuestos deben ser un objeto.' };
  }

  const camposArray = ['categoriasIngresos', 'categoriasEgresos', 'ingresos', 'egresos', 'pendientes', 'reglasRecurrentes'];
  for (const campo of camposArray) {
    if (!Array.isArray(datos[campo])) {
      return { valido: false, error: `El campo "${campo}" debe ser una lista.` };
    }
  }
  // Campos de versiones anteriores (fondos, movimientos de fondos, plan,
  // medidas, viaje, cotizaciones de vuelo, eliminados) pueden faltar; migrar()
  // los completa.
  for (const campo of ['fondos', 'fondoMovimientos', 'cotizacionesVuelo', 'medidas', 'viaje', 'eliminados']) {
    if (datos[campo] !== undefined && !Array.isArray(datos[campo])) {
      return { valido: false, error: `El campo "${campo}" debe ser una lista.` };
    }
  }
  if (datos.plan !== undefined && datos.plan !== null && (typeof datos.plan !== 'object' || Array.isArray(datos.plan))) {
    return { valido: false, error: 'El campo "plan" debe ser un objeto o null.' };
  }
  for (const fondo of datos.fondos || []) {
    if (!fondo || typeof fondo !== 'object' || typeof fondo.nombre !== 'string' || !fondo.nombre.trim()) {
      return { valido: false, error: 'Un fondo no tiene un nombre válido.' };
    }
    if (!Number.isInteger(fondo.objetivo) || fondo.objetivo <= 0) {
      return { valido: false, error: 'Un fondo tiene un objetivo inválido.' };
    }
    if (fondo.saldoInicial !== undefined && (!Number.isInteger(fondo.saldoInicial) || fondo.saldoInicial < 0)) {
      return { valido: false, error: 'Un fondo tiene un saldo inicial inválido.' };
    }
  }
  for (const mov of datos.fondoMovimientos || []) {
    const error = validarMovimientoFondo(mov);
    if (error) return { valido: false, error };
  }
  for (const cot of datos.cotizacionesVuelo || []) {
    const error = validarCotizacionVuelo(cot);
    if (error) return { valido: false, error };
  }

  const fechaPattern = /^\d{4}-\d{2}-\d{2}$/;
  for (const ingreso of datos.ingresos) {
    if (typeof ingreso.monto !== 'number' || ingreso.monto <= 0 || !Number.isInteger(ingreso.monto)) {
      return { valido: false, error: 'Un ingreso tiene un monto inválido.' };
    }
    if (ingreso.fecha && !fechaPattern.test(ingreso.fecha)) {
      return { valido: false, error: 'Un ingreso tiene una fecha inválida.' };
    }
  }
  for (const egreso of datos.egresos) {
    if (typeof egreso.monto !== 'number' || egreso.monto <= 0 || !Number.isInteger(egreso.monto)) {
      return { valido: false, error: 'Un egreso tiene un monto inválido.' };
    }
    if (egreso.fecha && !fechaPattern.test(egreso.fecha)) {
      return { valido: false, error: 'Un egreso tiene una fecha inválida.' };
    }
  }

  return { valido: true };
}

/**
 * Cuenta los registros de un documento, para mostrar un resumen del respaldo.
 */
export function contarRegistros(datos) {
  if (!datos) return { ingresos: 0, egresos: 0, pendientes: 0, reglas: 0, fondos: 0, total: 0 };
  const ingresos = datos.ingresos?.length || 0;
  const egresos = datos.egresos?.length || 0;
  const pendientes = datos.pendientes?.length || 0;
  const reglas = datos.reglasRecurrentes?.length || 0;
  const fondos = datos.fondos?.length || 0;
  return { ingresos, egresos, pendientes, reglas, fondos, total: ingresos + egresos + pendientes };
}

/**
 * Devuelve hasta `limite` categorías ordenadas por uso, completando con las
 * predeterminadas cuando todavía no hay historial.
 */
export function categoriasFrecuentes(movimientos, categorias, limite = 4) {
  const conteo = new Map();
  for (const mov of movimientos || []) {
    if (!mov || !mov.categoriaId) continue;
    conteo.set(mov.categoriaId, (conteo.get(mov.categoriaId) || 0) + 1);
  }

  const usadas = categorias
    .filter((c) => conteo.has(c.id))
    .sort((a, b) => conteo.get(b.id) - conteo.get(a.id));
  const resto = categorias.filter((c) => !conteo.has(c.id));

  return [...usadas, ...resto].slice(0, limite);
}

/**
 * Movimiento más reciente de una lista, por fecha y luego por creación.
 */
export function movimientoReciente(movimientos) {
  if (!Array.isArray(movimientos) || movimientos.length === 0) return null;
  return [...movimientos].sort((a, b) => {
    const porFecha = compararFechas(b.fecha || '', a.fecha || '');
    if (porFecha !== 0) return porFecha;
    return (b.actualizadoEn || '').localeCompare(a.actualizadoEn || '');
  })[0] || null;
}

/**
 * Días completos transcurridos desde una fecha ISO. null si no hay fecha.
 */
export function diasDesde(iso, ahora = new Date()) {
  if (!iso) return null;
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return null;
  return Math.max(0, Math.floor((ahora.getTime() - fecha.getTime()) / 86400000));
}

/**
 * Datos de ejemplo, generados en memoria. Nunca se guardan ni se exportan.
 */
export function crearDatosDemo(moneda = 'MXN', hoy = hoyLocal(), ahora = new Date()) {
  const datos = crearDatosVacios(moneda);
  const opciones = { ahora, hoy };

  datos.ingresos.push(crearIngreso({
    monto: 850000,
    fecha: sumarDias(hoy, -3),
    categoriaId: 'cat-ing-trabajo',
    nota: 'Pago semanal',
    persona: 'el',
  }, { ...opciones, id: 'demo-ingreso-1' }));

  datos.egresos.push(
    crearEgreso({
      monto: 45000,
      fecha: sumarDias(hoy, -1),
      categoriaId: 'cat-egr-alimentacion',
      nota: 'Súper',
      persona: 'comun',
    }, { ...opciones, id: 'demo-egreso-1' }),
    crearEgreso({
      monto: 30000,
      fecha: sumarDias(hoy, -2),
      categoriaId: 'cat-egr-transporte',
      nota: 'Gasolina',
      persona: 'el',
    }, { ...opciones, id: 'demo-egreso-2' }),
    crearEgreso({
      monto: 120000,
      fecha: sumarDias(hoy, -5),
      categoriaId: 'cat-egr-servicios',
      nota: 'Luz',
      persona: 'ella',
    }, { ...opciones, id: 'demo-egreso-3' })
  );

  datos.presupuestos['cat-egr-alimentacion'] = 40000;
  datos.pendientes.push(crearPendiente({
    titulo: 'Pagar la renta',
    fechaLimite: sumarDias(hoy, 3),
    nota: 'Este es un pendiente de ejemplo',
  }, { ...opciones, id: 'demo-pendiente-1' }));

  datos.fondos.push(crearFondo({
    nombre: 'Fondo de emergencia',
    categoriaId: 'cat-egr-ahorro',
    saldoInicial: 150000,
    objetivo: 300000,
    fechaObjetivo: sumarDias(hoy, 180),
    nota: 'Ejemplo: cada egreso en «Ahorro» suma a este fondo.',
  }, { ...opciones, id: 'demo-fondo-1' }));

  return datos;
}

// ---------------------------------------------------------------------------
// Cierre semanal y almacenamiento
// ---------------------------------------------------------------------------

/**
 * Resumen de los últimos `dias` días (incluyendo hoy) contra el periodo
 * anterior. Solo lectura: no modifica datos.
 */
export function resumenSemanal(datos, hoy = hoyLocal(), opciones = {}) {
  const dias = opciones.dias || 7;
  const desde = sumarDias(hoy, -(dias - 1));
  const hastaAnterior = sumarDias(hoy, -dias);
  const desdeAnterior = sumarDias(hoy, -(dias * 2 - 1));
  const enRango = (fecha, desdeRango, hastaRango) => Boolean(fecha) && fecha >= desdeRango && fecha <= hastaRango;

  const ingresos = datos.ingresos || [];
  const egresos = datos.egresos || [];

  const ingresosActual = ingresos.filter((m) => enRango(m.fecha, desde, hoy));
  const egresosActual = egresos.filter((m) => enRango(m.fecha, desde, hoy));
  const ingresosAnterior = ingresos.filter((m) => enRango(m.fecha, desdeAnterior, hastaAnterior));
  const egresosAnterior = egresos.filter((m) => enRango(m.fecha, desdeAnterior, hastaAnterior));

  const sumar = (lista) => lista.reduce((total, m) => total + m.monto, 0);

  const totalIngresos = sumar(ingresosActual);
  const totalEgresos = sumar(egresosActual);
  const totalIngresosAnterior = sumar(ingresosAnterior);
  const totalEgresosAnterior = sumar(egresosAnterior);

  const porCategoria = new Map();
  for (const egreso of egresosActual) {
    porCategoria.set(egreso.categoriaId, (porCategoria.get(egreso.categoriaId) || 0) + egreso.monto);
  }
  const topCategorias = Array.from(porCategoria.entries())
    .map(([categoriaId, total]) => {
      const cat = (datos.categoriasEgresos || []).find((c) => c.id === categoriaId);
      return {
        categoriaId,
        nombre: cat ? cat.nombre : 'Otros',
        color: cat ? cat.color : '#757575',
        total,
      };
    })
    .sort((a, b) => b.total - a.total)
    .slice(0, 3);

  const presupuestosAlerta = resumenPresupuestos(
    egresos,
    mesDe(hoy),
    datos.categoriasEgresos || [],
    datos.presupuestos || {}
  )
    .filter((p) => p.porcentaje !== null && p.porcentaje >= 80)
    .sort((a, b) => b.porcentaje - a.porcentaje);

  const movimientos = ingresosActual.length + egresosActual.length;
  const movimientosAnterior = ingresosAnterior.length + egresosAnterior.length;

  return {
    desde,
    hasta: hoy,
    desdeAnterior,
    hastaAnterior,
    actual: {
      ingresos: totalIngresos,
      egresos: totalEgresos,
      balance: totalIngresos - totalEgresos,
      movimientos,
    },
    anterior: {
      ingresos: totalIngresosAnterior,
      egresos: totalEgresosAnterior,
      balance: totalIngresosAnterior - totalEgresosAnterior,
      movimientos: movimientosAnterior,
    },
    diferencia: {
      ingresos: totalIngresos - totalIngresosAnterior,
      egresos: totalEgresos - totalEgresosAnterior,
      balance: (totalIngresos - totalEgresos) - (totalIngresosAnterior - totalEgresosAnterior),
    },
    topCategorias,
    presupuestosAlerta,
    vacia: movimientos === 0 && movimientosAnterior === 0,
  };
}

/**
 * Tamaño del documento serializado: caracteres (como los cuenta localStorage)
 * y bytes UTF-8 (para una estimación conservadora).
 */
export function tamanoJson(datos) {
  const texto = JSON.stringify(datos ?? null);
  return {
    caracteres: texto.length,
    bytes: new TextEncoder().encode(texto).length,
  };
}

export const LIMITE_LOCALSTORAGE_BYTES = 5 * 1024 * 1024;

/**
 * Uso estimado del espacio disponible en localStorage.
 */
export function usoAlmacenamiento(datos, limiteBytes = LIMITE_LOCALSTORAGE_BYTES) {
  const { caracteres, bytes } = tamanoJson(datos);
  const porcentaje = limiteBytes > 0 ? Math.min(100, Math.round((bytes * 100) / limiteBytes)) : 0;
  return { caracteres, bytes, limiteBytes, porcentaje };
}

/**
 * Formatea bytes en B, KB o MB para mostrar en ajustes.
 */
export function formatearBytes(bytes) {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) {
    const kb = bytes / 1024;
    return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
