// ============================================================================
// Clara — Capa de almacenamiento con red de seguridad
// ============================================================================
// Aísla localStorage para que app.js no escriba directo. Toda escritura pasa
// por una clave temporal validada antes de promoverla, y toda migración deja
// una copia previa. Sin dependencias: recibe cualquier objeto tipo Storage.
// ============================================================================

import {
  VERSION_ESQUEMA,
  migrar,
  validarDatosGuardados,
  esVersionFutura,
  contarRegistros,
} from './core.js';

export const STORAGE_KEY = 'clara:datos';
export const STORAGE_NEXT_KEY = 'clara:datos:next';
export const STORAGE_CORRUPT_KEY = 'clara:datos:corrupto';
export const STORAGE_FUTURE_KEY = 'clara:datos:futuro';
export const SNAPSHOT_KEY = 'clara:snapshot';
export const SNAPSHOT_INFO_KEY = 'clara:snapshot:info';
export const RESPALDO_KEY = 'clara:ultimo-respaldo';
export const RESPALDO_VERIFICADO_KEY = 'clara:ultimo-respaldo-verificado';
export const RESPALDO_OMITIDO_KEY = 'clara:respaldo-omitido-hasta';

function leer(storage, clave) {
  try {
    return storage.getItem(clave);
  } catch {
    return null;
  }
}

function escribir(storage, clave, valor) {
  storage.setItem(clave, valor);
}

function borrar(storage, clave) {
  try {
    storage.removeItem(clave);
  } catch {
    /* ignorar */
  }
}

/**
 * Guarda una copia del documento antes de una operación destructiva.
 * Devuelve true si quedó guardada.
 */
export function crearSnapshot(storage, datosOJson) {
  const json = typeof datosOJson === 'string' ? datosOJson : JSON.stringify(datosOJson);
  try {
    const parsed = typeof datosOJson === 'string' ? JSON.parse(json) : datosOJson;
    escribir(storage, SNAPSHOT_KEY, json);
    escribir(storage, SNAPSHOT_INFO_KEY, JSON.stringify({
      fecha: new Date().toISOString(),
      version: parsed.version ?? null,
      registros: contarRegistros(parsed).total,
    }));
    return true;
  } catch {
    return false;
  }
}

export function haySnapshot(storage) {
  return Boolean(leer(storage, SNAPSHOT_KEY));
}

export function infoSnapshot(storage) {
  const raw = leer(storage, SNAPSHOT_INFO_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Carga el documento vivo.
 * estados: 'vacio' | 'ok' | 'corrupto' | 'futuro' | 'error'
 */
export function cargarDe(storage) {
  let raw;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return { estado: 'error', error: 'No se pudo leer el almacenamiento.' };
  }

  if (!raw) return { estado: 'vacio', datos: null };

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    try { escribir(storage, STORAGE_CORRUPT_KEY, raw); } catch { /* ignorar */ }
    return { estado: 'corrupto', datos: null };
  }

  if (esVersionFutura(parsed)) {
    // No degradar en silencio: se conserva intacto y se pide actualizar.
    try { escribir(storage, STORAGE_FUTURE_KEY, raw); } catch { /* ignorar */ }
    return { estado: 'futuro', datos: null, version: parsed.version };
  }

  const validacion = validarDatosGuardados(parsed);
  if (!validacion.valido) {
    try { escribir(storage, STORAGE_CORRUPT_KEY, raw); } catch { /* ignorar */ }
    return { estado: 'corrupto', datos: null, error: validacion.error };
  }

  const migrado = parsed.version < VERSION_ESQUEMA;
  if (migrado && !crearSnapshot(storage, raw)) {
    return {
      estado: 'error',
      datos: null,
      error: 'No hay espacio para guardar una copia antes de actualizar los datos.',
    };
  }

  const datos = migrar(parsed);
  const revision = validarDatosGuardados(datos);
  if (!revision.valido) {
    return { estado: 'corrupto', datos: null, error: revision.error };
  }

  return { estado: 'ok', datos, migrado };
}

/**
 * Escribe el documento con doble clave: primero en la temporal, se relee y
 * valida, y solo entonces se promueve. Una interrupción no deja la clave viva
 * a medias.
 */
export function guardarEn(storage, datos) {
  const validacion = validarDatosGuardados(datos);
  if (!validacion.valido) {
    return { ok: false, error: 'datos_invalidos', detalle: validacion.error };
  }

  let json;
  try {
    json = JSON.stringify(datos);
  } catch {
    return { ok: false, error: 'serializacion' };
  }

  try {
    escribir(storage, STORAGE_NEXT_KEY, json);
    const releido = JSON.parse(storage.getItem(STORAGE_NEXT_KEY));
    const revision = validarDatosGuardados(releido);
    if (!revision.valido) {
      borrar(storage, STORAGE_NEXT_KEY);
      return { ok: false, error: 'verificacion', detalle: revision.error };
    }
    escribir(storage, STORAGE_KEY, json);
    borrar(storage, STORAGE_NEXT_KEY);
    return { ok: true };
  } catch (e) {
    borrar(storage, STORAGE_NEXT_KEY);
    if (e && (e.name === 'QuotaExceededError' || e.code === 22)) {
      return { ok: false, error: 'cuota' };
    }
    return { ok: false, error: 'escritura' };
  }
}

/**
 * Restaura la última copia interna. Devuelve { ok, datos } o { ok:false }.
 */
export function restaurarSnapshot(storage) {
  const raw = leer(storage, SNAPSHOT_KEY);
  if (!raw) return { ok: false, error: 'No hay copia interna.' };

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'La copia interna está dañada.' };
  }

  if (esVersionFutura(parsed)) {
    return { ok: false, error: 'La copia interna es de una versión más nueva.' };
  }

  const validacion = validarDatosGuardados(parsed);
  if (!validacion.valido) {
    return { ok: false, error: 'La copia interna no es válida.' };
  }

  const datos = migrar(parsed);
  const escritura = guardarEn(storage, datos);
  if (!escritura.ok) return { ok: false, error: 'No se pudo restaurar la copia.' };

  return { ok: true, datos };
}

/**
 * Descarta la copia interna una vez que el usuario confirmó que todo está bien.
 */
export function olvidarSnapshot(storage) {
  borrar(storage, SNAPSHOT_KEY);
  borrar(storage, SNAPSHOT_INFO_KEY);
}
