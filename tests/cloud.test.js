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
