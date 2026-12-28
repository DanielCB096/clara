import assert from 'node:assert/strict';
import test from 'node:test';

import {
  normalizarConfigNube,
  iniciarSesionNube,
  refrescarSesionNube,
  descargarDocumentoNube,
  guardarDocumentoNube,
  sesionPorVencer,
  asegurarSesionNube,
  parsearHashAutenticacion,
  solicitarRecuperacionNube,
  restablecerPasswordNube,
} from '../cloud.js';

const CONFIG = { url: 'https://demo.supabase.co/', anonKey: 'anon-publica', docId: 'pareja' };

function respuesta(status, cuerpo) {
  const texto = typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo);
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => texto,
  };
}

test('normalizarConfigNube: descarta placeholders y normaliza URL', () => {
  assert.equal(normalizarConfigNube(null), null);
  assert.equal(normalizarConfigNube({ url: '', anonKey: 'x' }), null);
  assert.equal(normalizarConfigNube({ url: 'https://TU-PROYECTO.supabase.co', anonKey: 'abc' }), null);
  assert.equal(normalizarConfigNube({ url: 'https://abc.supabase.co', anonKey: 'TU-ANON-KEY' }), null);
  const cfg = normalizarConfigNube(CONFIG);
  assert.deepEqual(cfg, { url: 'https://demo.supabase.co', anonKey: 'anon-publica', docId: 'pareja' });
  assert.equal(normalizarConfigNube({ url: 'https://a.co', anonKey: 'k' }).docId, 'pareja');
});

test('iniciarSesionNube: envía credenciales y devuelve sesión normalizada', async () => {
  let llamada = null;
  const fetchImpl = async (url, opciones) => {
    llamada = { url, opciones };
    return respuesta(200, {
      access_token: 'access-1',
      refresh_token: 'refresh-1',
      expires_in: 3600,
      user: { id: 'u-1', email: 'el@example.com' },
    });
  };

  const sesion = await iniciarSesionNube(CONFIG, ' el@example.com ', 'secreta', { fetchImpl });
  assert.equal(llamada.url, 'https://demo.supabase.co/auth/v1/token?grant_type=password');
  assert.equal(llamada.opciones.method, 'POST');
  assert.equal(llamada.opciones.headers.apikey, 'anon-publica');
  assert.deepEqual(JSON.parse(llamada.opciones.body), { email: 'el@example.com', password: 'secreta' });
  assert.equal(sesion.accessToken, 'access-1');
  assert.equal(sesion.refreshToken, 'refresh-1');
  assert.equal(sesion.user.id, 'u-1');
  assert.equal(sesion.user.email, 'el@example.com');
  assert.ok(sesion.expiresAt > Date.now());
  assert.equal(sesionPorVencer(sesion), false);
});

test('iniciarSesionNube: traduce credenciales inválidas y falta de conexión', async () => {
  const invalido = async () => respuesta(400, { error: 'invalid_grant', error_description: 'Invalid login credentials' });
  await assert.rejects(
    () => iniciarSesionNube(CONFIG, 'a@b.c', 'mala', { fetchImpl: invalido }),
    /Correo o contraseña incorrectos/
  );

  const caido = async () => { throw new Error('network'); };
  await assert.rejects(
    () => iniciarSesionNube(CONFIG, 'a@b.c', 'x', { fetchImpl: caido }),
    /No hay conexión con la nube/
  );

  await assert.rejects(() => iniciarSesionNube({ url: '', anonKey: '' }, 'a', 'b'), /no está configurada/i);
});

test('refrescarSesionNube y asegurarSesionNube', async () => {
  const fetchImpl = async (url, opciones) => {
    assert.equal(url, 'https://demo.supabase.co/auth/v1/token?grant_type=refresh_token');
    assert.deepEqual(JSON.parse(opciones.body), { refresh_token: 'refresh-viejo' });
    return respuesta(200, { access_token: 'access-2', refresh_token: 'refresh-2', expires_in: 3600, user: { id: 'u-1', email: 'el@example.com' } });
  };

  const nueva = await refrescarSesionNube(CONFIG, 'refresh-viejo', { fetchImpl });
  assert.equal(nueva.accessToken, 'access-2');
  assert.equal(nueva.refreshToken, 'refresh-2');

  const vencida = { accessToken: 'a', refreshToken: 'refresh-viejo', expiresAt: Date.now() - 1000, user: { id: 'u-1' } };
  assert.equal(sesionPorVencer(vencida), true);
  const renovada = await asegurarSesionNube(CONFIG, vencida, { fetchImpl });
  assert.equal(renovada.accessToken, 'access-2');

  const vigente = { accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 3600000, user: { id: 'u-1' } };
  assert.equal(await asegurarSesionNube(CONFIG, vigente, { fetchImpl }), vigente);
  assert.equal(await asegurarSesionNube(CONFIG, null), null);
});

test('descargarDocumentoNube: fila con versión, tabla vacía y documento vacío', async () => {
  const sesion = { accessToken: 'tok', user: { id: 'u-1' } };
  let llamada = null;

  const conFila = async (url, opciones) => {
    llamada = { url, opciones };
    return respuesta(200, [{ id: 'pareja', data: { version: 3, ingresos: [] }, version: 7, updated_at: '2027-01-01T00:00:00Z', updated_by: 'u-1' }]);
  };
  const r = await descargarDocumentoNube(CONFIG, sesion, { fetchImpl: conFila });
  assert.equal(llamada.url, 'https://demo.supabase.co/rest/v1/clara_doc?id=eq.pareja&select=id,data,version,updated_at,updated_by');
  assert.equal(llamada.opciones.headers.Authorization, 'Bearer tok');
  assert.deepEqual(r.documento, { version: 3, ingresos: [] });
  assert.equal(r.version, 7);
  assert.equal(r.actualizadoEn, '2027-01-01T00:00:00Z');

  const vacia = async () => respuesta(200, []);
  assert.equal(await descargarDocumentoNube(CONFIG, sesion, { fetchImpl: vacia }), null);

  const docVacio = async () => respuesta(200, [{ id: 'pareja', data: {}, version: 1, updated_at: '' }]);
  const rv = await descargarDocumentoNube(CONFIG, sesion, { fetchImpl: docVacio });
  assert.equal(rv.documento, null);
  assert.equal(rv.version, 1);
});

test('guardarDocumentoNube: RPC condicional por versión (ok y conflicto)', async () => {
  const sesion = { accessToken: 'tok', user: { id: 'u-1' } };
  let llamada = null;
  const fetchImpl = async (url, opciones) => {
    llamada = { url, opciones };
    return respuesta(200, {
      ok: true,
      version: 4,
      data: { version: 3, ingresos: [{ id: 'i1' }] },
      actualizadoEn: '2027-01-02T00:00:00Z',
      actualizadoPor: 'u-1',
    });
  };

  const documento = { version: 3, ingresos: [{ id: 'i1' }] };
  const r = await guardarDocumentoNube(CONFIG, sesion, documento, 3, { fetchImpl });
  assert.equal(llamada.url, 'https://demo.supabase.co/rest/v1/rpc/guardar_clara_doc');
  assert.equal(llamada.opciones.method, 'POST');
  assert.equal(llamada.opciones.headers.Authorization, 'Bearer tok');
  const cuerpo = JSON.parse(llamada.opciones.body);
  assert.deepEqual(cuerpo, { p_doc_id: 'pareja', p_expected_version: 3, p_data: documento });
  assert.equal(r.ok, true);
  assert.equal(r.version, 4);
  assert.equal(r.actualizadoEn, '2027-01-02T00:00:00Z');

  // Conflicto: otro dispositivo escribió antes (versión distinta)
  const fetchConflicto = async () => respuesta(200, {
    ok: false,
    version: 5,
    data: { version: 3, ingresos: [{ id: 'i-otro' }] },
    actualizadoEn: '2027-01-02T00:00:05Z',
  });
  const rc = await guardarDocumentoNube(CONFIG, sesion, documento, 3, { fetchImpl: fetchConflicto });
  assert.equal(rc.ok, false);
  assert.equal(rc.version, 5);
  assert.deepEqual(rc.documento, { version: 3, ingresos: [{ id: 'i-otro' }] });
});

// ---------------------------------------------------------------------------
// Recuperación de contraseña
// ---------------------------------------------------------------------------

test('parsearHashAutenticacion: lee tokens de recuperación y errores del hash', () => {
  const ok = parsearHashAutenticacion('#access_token=abc&refresh_token=def&expires_in=3600&token_type=bearer&type=recovery');
  assert.deepEqual(ok, {
    type: 'recovery',
    accessToken: 'abc',
    refreshToken: 'def',
    error: '',
    errorDescription: '',
  });

  const err = parsearHashAutenticacion('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired&type=recovery');
  assert.equal(err.type, 'recovery');
  assert.equal(err.error, 'access_denied');
  assert.match(err.errorDescription, /invalid|expired/i);
  assert.equal(err.accessToken, '');

  assert.equal(parsearHashAutenticacion(''), null);
  assert.equal(parsearHashAutenticacion('#seccion'), null);
  assert.equal(parsearHashAutenticacion('#foo=bar'), null);
});

test('solicitarRecuperacionNube: envía el correo con redirect_to y traduce errores', async () => {
  let llamada = null;
  const fetchImpl = async (url, opciones) => {
    llamada = { url, opciones };
    return respuesta(200, {});
  };
  const ok = await solicitarRecuperacionNube(CONFIG, ' daniel@example.com ', {
    redirectTo: 'https://clara-pareja.netlify.app/',
    fetchImpl,
  });
  assert.equal(ok, true);
  assert.equal(llamada.url, 'https://demo.supabase.co/auth/v1/recover?redirect_to=https%3A%2F%2Fclara-pareja.netlify.app%2F');
  assert.equal(llamada.opciones.method, 'POST');
  assert.equal(llamada.opciones.headers.apikey, 'anon-publica');
  assert.deepEqual(JSON.parse(llamada.opciones.body), { email: 'daniel@example.com' });

  // Sin redirect_to no se agrega query.
  let urlSin = '';
  await solicitarRecuperacionNube(CONFIG, 'a@b.co', { fetchImpl: async (url) => { urlSin = url; return respuesta(200, {}); } });
  assert.equal(urlSin, 'https://demo.supabase.co/auth/v1/recover');

  await assert.rejects(() => solicitarRecuperacionNube(CONFIG, 'no-es-correo', { fetchImpl }), /correo válido/i);
  await assert.rejects(() => solicitarRecuperacionNube(CONFIG, 'a@b.co', { fetchImpl: async () => respuesta(429, { msg: 'rate limit' }) }), /demasiados correos/i);
  await assert.rejects(() => solicitarRecuperacionNube(CONFIG, 'a@b.co', { fetchImpl: async () => respuesta(400, { msg: 'User not found' }) }), /si el correo está registrado/i);
  await assert.rejects(() => solicitarRecuperacionNube(CONFIG, 'a@b.co', { fetchImpl: async () => { throw new Error('x'); } }), /No hay conexión/i);
});

test('restablecerPasswordNube: PUT /auth/v1/user con Bearer y validaciones', async () => {
  let llamada = null;
  const fetchImpl = async (url, opciones) => {
    llamada = { url, opciones };
    return respuesta(200, { id: 'u-1', email: 'a@b.co' });
  };
  const r = await restablecerPasswordNube(CONFIG, 'token-recovery', 'NuevaClave123', { fetchImpl });
  assert.equal(r.id, 'u-1');
  assert.equal(llamada.url, 'https://demo.supabase.co/auth/v1/user');
  assert.equal(llamada.opciones.method, 'PUT');
  assert.equal(llamada.opciones.headers.apikey, 'anon-publica');
  assert.equal(llamada.opciones.headers.Authorization, 'Bearer token-recovery');
  assert.deepEqual(JSON.parse(llamada.opciones.body), { password: 'NuevaClave123' });

  await assert.rejects(() => restablecerPasswordNube(CONFIG, '', 'NuevaClave123', { fetchImpl }), /enlace de recuperación/i);
  await assert.rejects(() => restablecerPasswordNube(CONFIG, 'tok', 'corta', { fetchImpl }), /al menos 8/i);
  await assert.rejects(
    () => restablecerPasswordNube(CONFIG, 'tok', 'NuevaClave123', { fetchImpl: async () => respuesta(401, { msg: 'invalid JWT' }) }),
    /expiró o no es válido/i
  );
  await assert.rejects(
    () => restablecerPasswordNube(CONFIG, 'tok', 'NuevaClave123', { fetchImpl: async () => respuesta(422, { error_code: 'weak_password', msg: 'weak' }) }),
    /no cumple los requisitos/i
  );
});
