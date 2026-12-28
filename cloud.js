// ============================================================================
// Clara — Capa de nube opcional (Supabase Auth + PostgREST, sin SDK)
// ============================================================================
// Solo usa fetch. La app sigue funcionando local si no hay configuración.
// El documento compartido vive en la tabla public.clara_doc (id = docId).
// ============================================================================

export function normalizarConfigNube(config) {
  if (!config || typeof config !== 'object') return null;
  const url = String(config.url || '').trim().replace(/\/+$/, '');
  const anonKey = String(config.anonKey || '').trim();
  if (!url || !anonKey) return null;
  if (url.includes('TU-PROYECTO') || anonKey.includes('TU-ANON-KEY')) return null;
  return { url, anonKey, docId: String(config.docId || 'pareja') };
}

function mensajeDeError(datos, respaldo) {
  if (!datos) return respaldo;
  return datos.error_description || datos.msg || datos.message || datos.error || respaldo;
}

async function pedirJson(fetchImpl, url, opciones, respaldoError) {
  let respuesta;
  try {
    respuesta = await fetchImpl(url, opciones);
  } catch {
    const err = new Error('No hay conexión con la nube. Revisa tu internet e inténtalo de nuevo.');
    err.codigo = 'sin-conexion';
    throw err;
  }

  const texto = await respuesta.text();
  let datos = null;
  if (texto) {
    try { datos = JSON.parse(texto); } catch { datos = null; }
  }

  if (!respuesta.ok) {
    const err = new Error(mensajeDeError(datos, respaldoError || `Error ${respuesta.status}`));
    err.status = respuesta.status;
    err.codigo = (datos && (datos.error_code || datos.code)) || datos?.error || '';
    throw err;
  }
  return datos;
}

function sesionDesdeToken(datos) {
  const expiraMs = datos.expires_at
    ? datos.expires_at * 1000
    : Date.now() + (Number(datos.expires_in) || 3600) * 1000;
  return {
    accessToken: datos.access_token,
    refreshToken: datos.refresh_token,
    expiresAt: expiraMs,
    user: {
      id: datos.user?.id || null,
      email: datos.user?.email || '',
    },
  };
}

/**
 * Inicia sesión con correo y contraseña (Supabase Auth).
 */
export async function iniciarSesionNube(config, email, password, opciones = {}) {
  const cfg = normalizarConfigNube(config);
  if (!cfg) throw new Error('La nube no está configurada.');
  const fetchImpl = opciones.fetchImpl || globalThis.fetch;

  try {
    const datos = await pedirJson(
      fetchImpl,
      `${cfg.url}/auth/v1/token?grant_type=password`,
      {
        method: 'POST',
        headers: { apikey: cfg.anonKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: String(email || '').trim(), password: String(password || '') }),
      },
      'No se pudo iniciar sesión.'
    );
    if (!datos?.access_token) throw new Error('La nube no devolvió una sesión válida.');
    return sesionDesdeToken(datos);
  } catch (err) {
    if (err.codigo === 'invalid_credentials' || err.codigo === 'invalid_grant' || err.status === 400) {
      throw new Error('Correo o contraseña incorrectos.');
    }
    if (err.codigo === 'email_not_confirmed') {
      throw new Error('Tu correo aún no está confirmado. Revisa tu bandeja o pide que lo confirmen en Supabase.');
    }
    throw err;
  }
}

/**
 * Renueva el access token con el refresh token.
 */
export async function refrescarSesionNube(config, refreshToken, opciones = {}) {
  const cfg = normalizarConfigNube(config);
  if (!cfg) throw new Error('La nube no está configurada.');
  if (!refreshToken) throw new Error('La sesión expiró. Vuelve a iniciar sesión.');
  const fetchImpl = opciones.fetchImpl || globalThis.fetch;

  const datos = await pedirJson(
    fetchImpl,
    `${cfg.url}/auth/v1/token?grant_type=refresh_token`,
    {
      method: 'POST',
      headers: { apikey: cfg.anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    },
    'La sesión expiró. Vuelve a iniciar sesión.'
  );
  if (!datos?.access_token) throw new Error('La sesión expiró. Vuelve a iniciar sesión.');
  return sesionDesdeToken(datos);
}

/**
 * Cierra la sesión en Supabase (mejor esfuerzo).
 */
export async function cerrarSesionNube(config, accessToken, opciones = {}) {
  const cfg = normalizarConfigNube(config);
  if (!cfg || !accessToken) return;
  const fetchImpl = opciones.fetchImpl || globalThis.fetch;
  try {
    await fetchImpl(`${cfg.url}/auth/v1/logout`, {
      method: 'POST',
      headers: { apikey: cfg.anonKey, Authorization: `Bearer ${accessToken}` },
    });
  } catch {
    // sin conexión: la sesión local se borra igual
  }
}

export function sesionPorVencer(sesion, margenMs = 60000) {
  return !sesion || !sesion.expiresAt || sesion.expiresAt <= Date.now() + margenMs;
}

/**
 * Garantiza una sesión vigente; refresca si está por vencer.
 */
export async function asegurarSesionNube(config, sesion, opciones = {}) {
  if (!sesion) return null;
  if (!sesionPorVencer(sesion, opciones.margenMs)) return sesion;
  if (!sesion.refreshToken) return null;
  try {
    return await refrescarSesionNube(config, sesion.refreshToken, opciones);
  } catch (err) {
    // Si no hay internet, conservamos la sesión para reintentar después.
    if (err && err.codigo === 'sin-conexion') throw err;
    return null;
  }
}

/**
 * Descarga el documento compartido y su número de versión.
 * Devuelve null si la tabla no tiene fila para el docId.
 * Retorna { documento, version, actualizadoEn, actualizadoPor };
 * `documento` es null si la fila aún está vacía (data = {}).
 */
export async function descargarDocumentoNube(config, sesion, opciones = {}) {
  const cfg = normalizarConfigNube(config);
  if (!cfg) throw new Error('La nube no está configurada.');
  const fetchImpl = opciones.fetchImpl || globalThis.fetch;
  const url = `${cfg.url}/rest/v1/clara_doc?id=eq.${encodeURIComponent(cfg.docId)}&select=id,data,version,updated_at,updated_by`;
  const datos = await pedirJson(fetchImpl, url, {
    method: 'GET',
    headers: {
      apikey: cfg.anonKey,
      Authorization: `Bearer ${sesion.accessToken}`,
      Accept: 'application/json',
    },
  }, 'No se pudo leer la nube.');

  if (!Array.isArray(datos) || datos.length === 0) return null;
  const fila = datos[0];
  const doc = fila.data;
  const vacio = !doc || typeof doc !== 'object' || Array.isArray(doc) || Object.keys(doc).length === 0;
  return {
    documento: vacio ? null : doc,
    version: Number.isFinite(Number(fila.version)) ? Number(fila.version) : 1,
    actualizadoEn: fila.updated_at || '',
    actualizadoPor: fila.updated_by || null,
  };
}

/**
 * Guarda el documento compartido mediante la función SQL
 * `public.guardar_clara_doc(p_doc_id, p_expected_version, p_data)`.
 *
 * La función hace un UPDATE condicional por versión en una sola transacción:
 * - Si la versión coincide: guarda, incrementa version y devuelve ok: true.
 * - Si otro dispositivo escribió antes: no guarda y devuelve ok: false con la
 *   versión y el documento actuales para que el cliente vuelva a fusionar.
 *
 * Retorna { ok, version, documento, actualizadoEn, actualizadoPor }.
 */
export async function guardarDocumentoNube(config, sesion, documento, versionEsperada, opciones = {}) {
  const cfg = normalizarConfigNube(config);
  if (!cfg) throw new Error('La nube no está configurada.');
  const fetchImpl = opciones.fetchImpl || globalThis.fetch;
  const url = `${cfg.url}/rest/v1/rpc/guardar_clara_doc`;
  const datos = await pedirJson(fetchImpl, url, {
    method: 'POST',
    headers: {
      apikey: cfg.anonKey,
      Authorization: `Bearer ${sesion.accessToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      p_doc_id: cfg.docId,
      p_expected_version: Number(versionEsperada) || 0,
      p_data: documento,
    }),
  }, 'No se pudo guardar en la nube.');

  const r = Array.isArray(datos) ? datos[0] : datos;
  if (!r || typeof r !== 'object') throw new Error('La nube no devolvió una respuesta válida.');
  return {
    ok: Boolean(r.ok),
    version: Number.isFinite(Number(r.version)) ? Number(r.version) : Number(versionEsperada) || 1,
    documento: r.data && typeof r.data === 'object' ? r.data : null,
    actualizadoEn: r.actualizadoEn || r.updated_at || '',
    actualizadoPor: r.actualizadoPor || r.updated_by || null,
  };
}
