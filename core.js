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
 * Versión del esquema que entiende esta build. Si los datos guardados traen
 * una versión mayor, la app no debe abrirlos: los deja intactos y avisa.
 */
export const VERSION_ESQUEMA = 1;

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
  };
}

/**
 * Migra datos de versiones anteriores a la actual (v1).
 * En v1 solo valida y completa campos faltantes.
 */
export function migrar(datos) {
  if (!datos || typeof datos !== 'object') return crearDatosVacios();

  const version = datos.version || 0;

  // Asegurar estructura base
  const migrado = {
    version: VERSION_ESQUEMA,
    configuracion: datos.configuracion || { moneda: 'MXN', tema: 'auto', locale: 'es-MX' },
    categoriasIngresos: Array.isArray(datos.categoriasIngresos) ? datos.categoriasIngresos : CATEGORIAS_INGRESOS_DEFAULT.map((c) => ({ ...c })),
    categoriasEgresos: Array.isArray(datos.categoriasEgresos) ? datos.categoriasEgresos : CATEGORIAS_EGRESOS_DEFAULT.map((c) => ({ ...c })),
    presupuestos: datos.presupuestos || {},
    ingresos: Array.isArray(datos.ingresos) ? datos.ingresos : [],
    egresos: Array.isArray(datos.egresos) ? datos.egresos : [],
    pendientes: Array.isArray(datos.pendientes) ? datos.pendientes : [],
    reglasRecurrentes: Array.isArray(datos.reglasRecurrentes) ? datos.reglasRecurrentes : (Array.isArray(datos.recurrentes) ? datos.recurrentes : []),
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

  const ts = ahora.toISOString();
  return {
    id: opciones.id || createId(),
    monto,
    fecha,
    categoriaId: input.categoriaId,
    nota: input.nota || '',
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

  const ts = ahora.toISOString();
  return {
    id: opciones.id || createId(),
    monto,
    fecha,
    categoriaId: input.categoriaId,
    nota: input.nota || '',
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

  if (!monto || monto <= 0) throw new Error('El monto debe ser mayor a 0.');
  if (!input.categoriaId) throw new Error('La categoría es obligatoria.');
  if (!input.fechaInicio) throw new Error('La fecha de inicio es obligatoria.');
  if (!['semanal', 'quincenal', 'mensual'].includes(input.frecuencia)) {
    throw new Error('La frecuencia debe ser semanal, quincenal o mensual.');
  }

  const ts = ahora.toISOString();
  return {
    id: opciones.id || createId(),
    monto,
    categoriaId: input.categoriaId,
    nota: input.nota || '',
    frecuencia: input.frecuencia,
    fechaInicio: input.fechaInicio,
    activa: true,
    omitidas: [],
    creadoEn: ts,
    actualizadoEn: ts,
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
 * Genera ingresos pendientes de reglas recurrentes.
 * Idempotente: no duplica si ya existe (reglaId + fecha).
 * Retorna { datos: nuevosDatos, generados: numero }.
 */
export function generarRecurrentesPendientes(datos, hoy) {
  let generados = 0;
  const ingresos = [...datos.ingresos];
  const reglas = [...datos.reglasRecurrentes];

  for (const regla of reglas) {
    if (!regla.activa) continue;

    const ocurrencias = calcularOcurrencias(regla, hoy);

    for (const fecha of ocurrencias) {
      // Verificar si ya existe un ingreso para esta regla y fecha
      const existe = ingresos.find(
        (ing) => ing.reglaId === regla.id && ing.fecha === fecha
      );
      if (existe) continue;

      // Crear ingreso autogenerado
      const ingreso = {
        id: createId(),
        monto: regla.monto,
        fecha,
        categoriaId: regla.categoriaId,
        nota: regla.nota ? `${regla.nota} (recurrente)` : 'Ingreso recurrente',
        reglaId: regla.id,
        autoGenerado: true,
        creadoEn: nowISO(),
        actualizadoEn: nowISO(),
      };
      ingresos.push(ingreso);
      generados++;
    }
  }

  return {
    datos: { ...datos, ingresos },
    generados,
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
          monto: regla.monto,
          categoriaId: regla.categoriaId,
          nota: regla.nota,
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
  const camposArray = ['categoriasIngresos', 'categoriasEgresos', 'ingresos', 'egresos', 'pendientes', 'reglasRecurrentes'];
  for (const campo of camposArray) {
    if (datos[campo] !== undefined && !Array.isArray(datos[campo])) {
      return { valido: false, error: `El campo "${campo}" debe ser una lista.` };
    }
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
  const nuevasCatsIngresos = fusionarMapa(categoriasIngresosActuales, importados.categoriasIngresos || []);
  const nuevasCatsEgresos = fusionarMapa(categoriasEgresosActuales, importados.categoriasEgresos || []);

  // Presupuestos y configuración se conservan del actual
  const fusionados = {
    ...actuales,
    ingresos: nuevosIngresos,
    egresos: nuevosEgresos,
    pendientes: nuevosPendientes,
    reglasRecurrentes: nuevasReglas,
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
  if (!datos) return { ingresos: 0, egresos: 0, pendientes: 0, reglas: 0, total: 0 };
  const ingresos = datos.ingresos?.length || 0;
  const egresos = datos.egresos?.length || 0;
  const pendientes = datos.pendientes?.length || 0;
  const reglas = datos.reglasRecurrentes?.length || 0;
  return { ingresos, egresos, pendientes, reglas, total: ingresos + egresos + pendientes };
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
  }, { ...opciones, id: 'demo-ingreso-1' }));

  datos.egresos.push(
    crearEgreso({
      monto: 45000,
      fecha: sumarDias(hoy, -1),
      categoriaId: 'cat-egr-alimentacion',
      nota: 'Súper',
    }, { ...opciones, id: 'demo-egreso-1' }),
    crearEgreso({
      monto: 30000,
      fecha: sumarDias(hoy, -2),
      categoriaId: 'cat-egr-transporte',
      nota: 'Gasolina',
    }, { ...opciones, id: 'demo-egreso-2' }),
    crearEgreso({
      monto: 120000,
      fecha: sumarDias(hoy, -5),
      categoriaId: 'cat-egr-servicios',
      nota: 'Luz',
    }, { ...opciones, id: 'demo-egreso-3' })
  );

  datos.presupuestos['cat-egr-alimentacion'] = 40000;
  datos.pendientes.push(crearPendiente({
    titulo: 'Pagar la renta',
    fechaLimite: sumarDias(hoy, 3),
    nota: 'Este es un pendiente de ejemplo',
  }, { ...opciones, id: 'demo-pendiente-1' }));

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
