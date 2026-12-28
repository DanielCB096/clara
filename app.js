// ============================================================================
// Clara — Lógica de la interfaz de usuario
// ============================================================================
// Importa core.js para lógica pura. Maneja DOM, eventos, almacenamiento.
// ============================================================================

import {
  // Dinero
  aCentavos,
  formatearMonto,
  // Fechas
  hoyLocal,
  mesDe,
  sumarDias,
  ultimoDiaDelMes,
  compararFechas,
  formatearFecha,
  // Categorías
  CATEGORIAS_INGRESOS_DEFAULT,
  CATEGORIAS_EGRESOS_DEFAULT,
  idOtros,
  PERSONAS,
  etiquetaPersona,
  normalizarPersona,
  crearDatosVacios,
  migrar,
  // Creación
  crearIngreso,
  crearEgreso,
  crearPendiente,
  crearReglaRecurrente,
  actualizarReglaRecurrente,
  // Filtros
  filtrarIngresos,
  filtrarEgresos,
  filtrarPendientes,
  ordenarPendientes,
  // Balance y presupuesto
  balanceMensual,
  resumenPresupuestos,
  nivelAlerta,
  // Recurrentes
  calcularOcurrencias,
  generarRecurrentesPendientes,
  proximasOcurrencias,
  // Pareja, fondos, CSV, plan, salud y viaje
  resumenPorPersona,
  crearFondo,
  crearAbonoFondo,
  crearRetiroFondo,
  calcularFondos,
  generarCSV,
  resumenPlan,
  crearMedida,
  calcularProgresoMedidas,
  crearItemViaje,
  resumenViaje,
  fusionarDocumentos3,
  documentosIguales,
  esCopiaConflicto,
  crearCotizacionVuelo,
  analizarCotizacionesVuelo,
  AMBITOS_VUELO,
  VUELOS_REFERENCIA,
  // Categorías
  eliminarCategoria,
  // Importar/exportar
  necesitaRespaldo,
  fusionarDatos,
  categoriasFrecuentes,
  movimientoReciente,
  empaquetarRespaldo,
  verificarIntegridadRespaldo,
  diasDesde,
  crearDatosDemo,
  contarRegistros,
  resumenSemanal,
  usoAlmacenamiento,
  formatearBytes,
  // Navegación
  mesAnterior,
  mesSiguiente,
  nombreMes,
  MONEDAS_DISPONIBLES,
} from './core.js';

import {
  RESPALDO_KEY,
  RESPALDO_VERIFICADO_KEY,
  RESPALDO_OMITIDO_KEY,
  cargarDe,
  guardarEn,
  crearSnapshot,
  restaurarSnapshot,
  haySnapshot,
  infoSnapshot,
} from './storage.js';

import {
  normalizarConfigNube,
  iniciarSesionNube,
  cerrarSesionNube,
  asegurarSesionNube,
  descargarDocumentoNube,
  guardarDocumentoNube,
  solicitarRecuperacionNube,
  restablecerPasswordNube,
  parsearHashAutenticacion,
} from './cloud.js';

// ============================================================================
// Almacenamiento (sección 11 de DECISIONES.md) y nube opcional
// ============================================================================

let datos = null;
let storageError = false;
let modoRecuperacion = null;
let migracionPendiente = false;
let modoDemo = false;

const NUBE_SESION_KEY = 'clara:nube:sesion';
const NUBE_BASE_KEY = 'clara:nube:base';
let nubeConfig = null;
let nubeSesion = null;
let nubeBase = null; // última copia sincronizada (base del merge de 3 vías)
let nubeVersion = null; // última versión remota conocida
let nubeDecision = null; // 'adoptar' cuando el local está vacío y la nube tiene datos
let nubeRemotoPendiente = null;
let nubeEstado = 'local'; // local | sin-config | desconectado | sincronizando | sincronizado | requiere-decision | sin-conexion | error
let nubeUltimoError = '';
let nubeUltimoSync = null;
let nubeProgramada = null;
let nubeSincronizando = false;
let nubePendienteSync = false;
let nubeAutoPausado = false;
let nubeIniciada = false;
let aplicandoNube = false;
let cuentaVista = 'login'; // 'login' | 'recuperar' dentro del diálogo de cuenta
let recuperacionTokens = null; // { accessToken, refreshToken } del enlace de recuperación

function cargar() {
  const resultado = cargarDe(localStorage);

  if (resultado.estado === 'ok') {
    migracionPendiente = Boolean(resultado.migrado);
    return resultado.datos;
  }
  if (resultado.estado === 'vacio') return null;

  // Corrupto, versión futura o sin espacio para la copia previa: no se toca
  // el documento y se ofrece la pantalla de recuperación.
  modoRecuperacion = resultado;
  return null;
}

function guardar(nuevosDatos) {
  datos = nuevosDatos;

  // El ejemplo es un arenero: se puede explorar, pero nunca se persiste.
  if (modoDemo) return true;

  if (storageError) return false;

  const resultado = guardarEn(localStorage, nuevosDatos);
  if (resultado.ok) {
    if (!aplicandoNube) programarSincronizacion();
    return true;
  }

  if (resultado.error === 'cuota') {
    storageError = true;
    mostrarStorageWarning();
  } else {
    showToast('No se pudo guardar. Descarga un respaldo ahora.');
  }
  return false;
}

function mostrarStorageWarning() {
  const el = document.getElementById('storage-warning');
  if (el) el.classList.remove('hidden');
}

// ============================================================================
// Nube opcional (cuentas + documento compartido) — Supabase
// ============================================================================

function leerSesionNube() {
  try {
    const raw = localStorage.getItem(NUBE_SESION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function guardarSesionNube(sesion) {
  nubeSesion = sesion;
  try {
    if (sesion) localStorage.setItem(NUBE_SESION_KEY, JSON.stringify(sesion));
    else localStorage.removeItem(NUBE_SESION_KEY);
  } catch {
    // sin almacenamiento: la sesión vive solo en memoria
  }
}

function leerBaseNube() {
  try {
    const raw = localStorage.getItem(NUBE_BASE_KEY);
    const obj = raw ? JSON.parse(raw) : null;
    if (obj && obj.doc && typeof obj.doc === 'object') {
      nubeBase = obj.doc;
      nubeVersion = Number.isFinite(Number(obj.version)) ? Number(obj.version) : null;
    }
  } catch {
    nubeBase = null;
    nubeVersion = null;
  }
}

function guardarBaseNube(doc, version, sello) {
  nubeBase = doc;
  nubeVersion = version;
  try {
    localStorage.setItem(NUBE_BASE_KEY, JSON.stringify({ doc, version, sello: sello || '' }));
  } catch {
    // si no cabe en localStorage, la base vive solo en memoria
  }
}

async function cargarConfigNube() {
  try {
    const respuesta = await fetch('cloud-config.json', { cache: 'no-store' });
    if (!respuesta.ok) return null;
    const json = await respuesta.json();
    return normalizarConfigNube(json);
  } catch {
    return null;
  }
}

function datosVaciosParaNube(d) {
  return !(
    d.ingresos?.length || d.egresos?.length || d.pendientes?.length ||
    d.reglasRecurrentes?.length || d.fondos?.length || d.medidas?.length ||
    d.viaje?.length || d.plan
  );
}

function textoEstadoNube() {
  if (nubeEstado === 'sincronizando') return 'Sincronizando…';
  if (nubeEstado === 'requiere-decision') return 'Este teléfono no tiene datos y en la nube ya hay datos de la pareja. Elige «Usar los datos de la nube» o sigue en modo local.';
  if (nubeEstado === 'sin-conexion') return 'Sin conexión. Tus cambios están guardados en este dispositivo y se subirán cuando vuelva el internet.';
  if (nubeEstado === 'error') return 'No se pudo sincronizar: ' + (nubeUltimoError || 'error desconocido');
  if (nubeEstado === 'sincronizado') {
    let texto = 'Sincronizado';
    if (nubeUltimoSync) {
      const fecha = new Date(nubeUltimoSync);
      if (!Number.isNaN(fecha.getTime())) {
        texto += ' · ' + fecha.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
      }
    }
    return texto + '. Los datos se comparten con la otra cuenta.';
  }
  return 'Sesión iniciada. Pulsa «Sincronizar ahora» o espera unos segundos.';
}

function actualizarUiNube() {
  const mostrar = (sel, visible) => {
    const el = $(sel);
    if (el) el.classList.toggle('hidden', !visible);
  };
  if (!nubeConfig) {
    mostrar('#cuenta-noconfig', true);
    mostrar('#cuenta-login', false);
    mostrar('#cuenta-recuperar', false);
    mostrar('#cuenta-sesion', false);
    mostrar('#cuenta-decision', false);
    return;
  }
  mostrar('#cuenta-noconfig', false);
  if (nubeSesion && nubeDecision === 'adoptar') {
    mostrar('#cuenta-login', false);
    mostrar('#cuenta-recuperar', false);
    mostrar('#cuenta-sesion', false);
    mostrar('#cuenta-decision', true);
  } else if (nubeSesion) {
    mostrar('#cuenta-login', false);
    mostrar('#cuenta-recuperar', false);
    mostrar('#cuenta-decision', false);
    mostrar('#cuenta-sesion', true);
    const usuario = $('#cuenta-usuario');
    if (usuario) usuario.textContent = `Sesión: ${nubeSesion.user?.email || '—'}`;
    const estado = $('#cuenta-estado');
    if (estado) estado.textContent = textoEstadoNube();
    const btn = $('#cuenta-sync');
    if (btn) btn.disabled = nubeSincronizando;
  } else if (cuentaVista === 'recuperar') {
    mostrar('#cuenta-login', false);
    mostrar('#cuenta-recuperar', true);
    mostrar('#cuenta-sesion', false);
    mostrar('#cuenta-decision', false);
  } else {
    mostrar('#cuenta-login', true);
    mostrar('#cuenta-recuperar', false);
    mostrar('#cuenta-sesion', false);
    mostrar('#cuenta-decision', false);
  }
}

function programarSincronizacion() {
  if (!nubeConfig || !nubeSesion || modoDemo || nubeAutoPausado || nubeDecision) return;
  clearTimeout(nubeProgramada);
  nubeProgramada = setTimeout(() => { sincronizarNube(); }, 1200);
}

function aplicarDocumentoNube(fusion) {
  if (documentosIguales(datos, fusion)) return false;
  aplicandoNube = true;
  try {
    datos = fusion;
    guardarEn(localStorage, datos);
  } finally {
    aplicandoNube = false;
  }
  renderizar();
  return true;
}

function adoptarNubePendiente() {
  const remoto = nubeRemotoPendiente;
  if (!remoto || !remoto.documento) return;
  // Si mientras tanto se capturaron datos en este teléfono, no se reemplazan:
  // se sincroniza normal (fusión de tres vías) para no perder nada.
  if (!datosVaciosParaNube(datos)) {
    nubeDecision = null;
    nubeRemotoPendiente = null;
    nubeEstado = 'sincronizando';
    actualizarUiNube();
    sincronizarNube({ avisar: true });
    return;
  }
  const fusion = migrar(remoto.documento);
  aplicandoNube = true;
  try {
    datos = fusion;
    guardarEn(localStorage, datos);
  } finally {
    aplicandoNube = false;
  }
  guardarBaseNube(remoto.documento, remoto.version, remoto.actualizadoEn);
  nubeUltimoSync = remoto.actualizadoEn || '';
  nubeDecision = null;
  nubeRemotoPendiente = null;
  nubeEstado = 'sincronizado';
  nubeUltimoError = '';
  nubeAutoPausado = false;
  renderizar();
  actualizarUiNube();
  showToast('Datos de la nube cargados en este teléfono');
}

async function sincronizarNube(opciones = {}) {
  if (!nubeConfig || !nubeSesion || modoDemo) return false;
  if (nubeSincronizando) {
    nubePendienteSync = true;
    return false;
  }

  nubeSincronizando = true;
  nubeEstado = 'sincronizando';
  actualizarUiNube();

  try {
    const sesion = await asegurarSesionNube(nubeConfig, nubeSesion);
    if (!sesion) {
      guardarSesionNube(null);
      nubeEstado = 'desconectado';
      nubeAutoPausado = true;
      nubeUltimoError = 'La sesión expiró. Vuelve a iniciar sesión; tus datos locales siguen aquí.';
      actualizarUiNube();
      if (opciones.avisar) showToast(nubeUltimoError);
      return false;
    }
    if (sesion !== nubeSesion) guardarSesionNube(sesion);

    let remoto = await descargarDocumentoNube(nubeConfig, sesion);
    if (!remoto) {
      throw new Error('No existe el documento compartido. Revisa que hayas ejecutado supabase/schema.sql.');
    }

    // Nube vacía (primer uso): subir lo local tal cual, con versión esperada.
    if (remoto.documento === null) {
      const fusion = migrar(datos);
      const guardado = await guardarDocumentoNube(nubeConfig, sesion, fusion, remoto.version);
      if (guardado.ok) {
        guardarBaseNube(fusion, guardado.version, guardado.actualizadoEn);
        nubeUltimoSync = guardado.actualizadoEn || '';
        nubeDecision = null;
        nubeRemotoPendiente = null;
        nubeEstado = 'sincronizado';
        nubeUltimoError = '';
        nubeAutoPausado = false;
        actualizarUiNube();
        if (opciones.avisar) showToast('Datos sincronizados');
        return true;
      }
      if (!guardado.documento) throw new Error('No se pudo guardar en la nube.');
      remoto = { documento: guardado.documento, version: guardado.version, actualizadoEn: guardado.actualizadoEn };
    }

    // El local está vacío y la nube tiene datos: preguntar antes de adoptar.
    if (remoto.documento && datosVaciosParaNube(datos) && !opciones.forzarSubida) {
      nubeRemotoPendiente = remoto;
      nubeDecision = 'adoptar';
      nubeEstado = 'requiere-decision';
      actualizarUiNube();
      if (opciones.avisar) {
        abrirDialogCuenta();
        showToast('Elige si quieres usar los datos de la nube en este teléfono.');
      }
      return false;
    }

    // Fusión de tres vías con reintentos si otro teléfono escribe a la vez.
    // Se guarda una foto del documento local al empezar: si la persona edita
    // mientras la red responde, esos cambios no se pisan al aplicar el resultado.
    const datosAlInicio = JSON.parse(JSON.stringify(datos));
    let fusionFinal = null;
    let selloFinal = '';
    const intentosMax = 3;

    for (let intento = 0; intento < intentosMax; intento++) {
      const fusion = fusionarDocumentos3(datosAlInicio, remoto.documento, nubeBase);
      const remotoNorm = migrar(remoto.documento);
      if (documentosIguales(fusion, remotoNorm)) {
        fusionFinal = fusion;
        selloFinal = remoto.actualizadoEn || '';
        guardarBaseNube(fusion, remoto.version, selloFinal);
        break;
      }

      const guardado = await guardarDocumentoNube(nubeConfig, sesion, fusion, remoto.version);
      if (guardado.ok) {
        fusionFinal = fusion;
        selloFinal = guardado.actualizadoEn || '';
        guardarBaseNube(fusion, guardado.version, selloFinal);
        break;
      }

      // Conflicto de versión: otro teléfono escribió entre la descarga y el RPC.
      if (guardado.documento) {
        remoto = { documento: guardado.documento, version: guardado.version, actualizadoEn: guardado.actualizadoEn };
        continue;
      }
      remoto = await descargarDocumentoNube(nubeConfig, sesion);
      if (!remoto || !remoto.documento) throw new Error('Conflicto de sincronización. Se reintentará.');
    }

    if (!fusionFinal) {
      nubeEstado = 'error';
      nubeUltimoError = 'Otro dispositivo está guardando a la vez. Se reintentará.';
      actualizarUiNube();
      return false;
    }

    // Si hubo ediciones locales mientras se sincronizaba, se fusionan contra lo
    // que quedó en la nube tomando la foto inicial como base (no se pierden).
    let fusionLocal = fusionFinal;
    if (!documentosIguales(datos, datosAlInicio)) {
      fusionLocal = fusionarDocumentos3(datos, fusionFinal, datosAlInicio);
    }
    const conflictosAntes = JSON.stringify(datosAlInicio).includes('-conflicto-');
    aplicarDocumentoNube(fusionLocal);
    const hayConflictos = JSON.stringify(fusionLocal).includes('-conflicto-');
    const quedanCambiosLocales = !documentosIguales(fusionLocal, fusionFinal);

    nubeUltimoSync = selloFinal;
    nubeEstado = 'sincronizado';
    nubeUltimoError = '';
    nubeAutoPausado = false;
    nubeDecision = null;
    nubeRemotoPendiente = null;
    actualizarUiNube();

    // Lo que se capturó durante la subida se sube en la siguiente pasada.
    if (quedanCambiosLocales) programarSincronizacion();

    if (opciones.avisar) {
      showToast(hayConflictos && !conflictosAntes
        ? 'Datos sincronizados. Se detectó una edición simultánea y se conservaron ambas versiones.'
        : 'Datos sincronizados');
    } else if (hayConflictos && !conflictosAntes) {
      showToast('Se detectó una edición simultánea; se conservaron ambas versiones.');
    }
    return true;
  } catch (err) {
    const status = err.status;
    if (status === 401) {
      guardarSesionNube(null);
      nubeEstado = 'desconectado';
      nubeUltimoError = 'Tu sesión expiró. Vuelve a iniciar sesión; tus datos locales siguen aquí.';
      nubeAutoPausado = true;
    } else if (status === 403 || err.codigo === '42501') {
      nubeEstado = 'error';
      nubeUltimoError = 'Tu cuenta no está autorizada en este espacio (revisa clara_miembros).';
      nubeAutoPausado = true;
    } else {
      nubeEstado = err.codigo === 'sin-conexion' ? 'sin-conexion' : 'error';
      nubeUltimoError = err.message || 'Error de sincronización';
    }
    actualizarUiNube();
    if (opciones.avisar) showToast(nubeUltimoError);
    return false;
  } finally {
    nubeSincronizando = false;
    actualizarUiNube();
    if (nubePendienteSync) {
      nubePendienteSync = false;
      setTimeout(() => {
        if (nubeConfig && nubeSesion && !modoDemo && !nubeAutoPausado && !nubeDecision) sincronizarNube();
      }, 400);
    }
  }
}

function registrarEventosNube() {
  const puedeAuto = () => nubeConfig && nubeSesion && !modoDemo && !nubeAutoPausado && !nubeDecision;

  window.addEventListener('online', () => { if (puedeAuto()) sincronizarNube(); });
  window.addEventListener('focus', () => { if (puedeAuto()) sincronizarNube(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && puedeAuto()) sincronizarNube();
  });
  setInterval(() => {
    if (document.visibilityState === 'visible' && puedeAuto()) sincronizarNube();
  }, 25000);
}

async function iniciarNube() {
  if (nubeIniciada) return;
  nubeIniciada = true;
  registrarEventosNube();

  nubeConfig = await cargarConfigNube();
  if (!nubeConfig) {
    nubeEstado = 'sin-config';
    actualizarUiNube();
    return;
  }
  nubeSesion = leerSesionNube();
  if (!nubeSesion) {
    nubeEstado = 'desconectado';
    actualizarUiNube();
    return;
  }
  nubeDecision = null;
  nubeRemotoPendiente = null;
  nubeAutoPausado = false;
  leerBaseNube();
  await sincronizarNube();
}

function abrirDialogCuenta() {
  const error = $('#cuenta-error');
  if (error) error.textContent = '';
  cuentaVista = 'login';
  const recError = $('#recuperar-error');
  if (recError) recError.textContent = '';
  const recMsg = $('#recuperar-msg');
  if (recMsg) { recMsg.textContent = ''; recMsg.classList.add('hidden'); }
  actualizarUiNube();
  $('#cuenta-dialog').classList.remove('hidden');
}

function cerrarDialogCuenta() {
  cuentaVista = 'login';
  $('#cuenta-dialog').classList.add('hidden');
}

function mostrarRecuperacionCuenta() {
  if (!nubeConfig) return;
  cuentaVista = 'recuperar';
  const email = ($('#cuenta-email')?.value || '').trim();
  const recEmail = $('#recuperar-email');
  if (recEmail) recEmail.value = email;
  const errorEl = $('#recuperar-error');
  if (errorEl) errorEl.textContent = '';
  const msgEl = $('#recuperar-msg');
  if (msgEl) { msgEl.textContent = ''; msgEl.classList.add('hidden'); }
  const btn = $('#recuperar-enviar');
  if (btn) { btn.disabled = false; btn.textContent = 'Enviar enlace'; }
  actualizarUiNube();
  if (recEmail) setTimeout(() => recEmail.focus(), 0);
}

function volverALoginCuenta() {
  cuentaVista = 'login';
  actualizarUiNube();
}

async function manejarRecuperacionNube(e) {
  e.preventDefault();
  if (!nubeConfig) return;
  const email = $('#recuperar-email').value.trim();
  const errorEl = $('#recuperar-error');
  const msgEl = $('#recuperar-msg');
  const btn = $('#recuperar-enviar');
  if (errorEl) errorEl.textContent = '';
  if (msgEl) { msgEl.textContent = ''; msgEl.classList.add('hidden'); }

  if (!email) {
    if (errorEl) errorEl.textContent = 'Escribe tu correo.';
    return;
  }
  if (btn) { btn.disabled = true; btn.textContent = 'Enviando…'; }
  try {
    const redirectTo = `${window.location.origin}${window.location.pathname}`;
    await solicitarRecuperacionNube(nubeConfig, email, { redirectTo });
    if (msgEl) {
      msgEl.textContent = 'Si el correo está registrado, te enviamos un enlace para restablecer tu contraseña. Revisa tu bandeja de entrada y la carpeta de spam.';
      msgEl.classList.remove('hidden');
    }
    showToast('Revisa tu correo para restablecer la contraseña');
  } catch (err) {
    if (errorEl) errorEl.textContent = err.message || 'No se pudo enviar el correo. Inténtalo de nuevo.';
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Enviar enlace'; }
  }
}

async function manejarLoginNube(e) {
  e.preventDefault();
  if (!nubeConfig) return;

  const email = $('#cuenta-email').value.trim();
  const password = $('#cuenta-password').value;
  const errorEl = $('#cuenta-error');
  if (errorEl) errorEl.textContent = '';

  nubeEstado = 'sincronizando';
  nubeSincronizando = true;
  actualizarUiNube();

  try {
    const sesion = await iniciarSesionNube(nubeConfig, email, password);
    guardarSesionNube(sesion);
    nubeAutoPausado = false;
    nubeDecision = null;
    nubeRemotoPendiente = null;
    cuentaVista = 'login';
    leerBaseNube();
    nubeSincronizando = false;
    $('#cuenta-password').value = '';
    const ok = await sincronizarNube({ avisar: true });
    if (!ok && nubeEstado === 'error' && errorEl) errorEl.textContent = nubeUltimoError;
  } catch (err) {
    nubeSincronizando = false;
    nubeEstado = 'desconectado';
    if (errorEl) errorEl.textContent = err.message || 'No se pudo iniciar sesión.';
    actualizarUiNube();
  }
}

async function cerrarSesionNubeApp() {
  await cerrarSesionNube(nubeConfig, nubeSesion?.accessToken);
  guardarSesionNube(null);
  nubeEstado = 'desconectado';
  nubeUltimoSync = null;
  nubeUltimoError = '';
  nubeDecision = null;
  nubeRemotoPendiente = null;
  nubeAutoPausado = false;
  cuentaVista = 'login';
  actualizarUiNube();
  showToast('Sesión cerrada. Los datos de este dispositivo se conservan.');
}

// ---------------------------------------------------------------------------
// Recuperación de contraseña (enlace del correo de Supabase Auth)
// ---------------------------------------------------------------------------

function limpiarHashUrl() {
  try {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  } catch {
    // si el navegador no lo permite, el hash queda pero no afecta
  }
}

function mostrarErrorReset(msg) {
  const errorEl = $('#reset-error');
  const intro = $('#reset-intro');
  const form = $('#reset-form');
  if (intro) intro.textContent = 'No se pudo restablecer la contraseña';
  if (errorEl) errorEl.textContent = msg;
  if (form) form.classList.add('hidden');
  $('#reset-dialog')?.classList.remove('hidden');
}

function cerrarDialogoReset() {
  $('#reset-dialog')?.classList.add('hidden');
  recuperacionTokens = null;
  limpiarHashUrl();
}

async function comprobarEnlaceRecuperacion() {
  const auth = parsearHashAutenticacion(window.location.hash);
  if (!auth) return;
  if (auth.type !== 'recovery' && !auth.error) return;

  if (auth.error) {
    mostrarErrorReset(auth.errorDescription || 'El enlace de recuperación expiró o no es válido. Solicita uno nuevo.');
    limpiarHashUrl();
    return;
  }
  if (!auth.accessToken) {
    mostrarErrorReset('El enlace de recuperación no es válido. Solicita uno nuevo.');
    limpiarHashUrl();
    return;
  }

  recuperacionTokens = { accessToken: auth.accessToken, refreshToken: auth.refreshToken || '' };
  if (!nubeConfig) nubeConfig = await cargarConfigNube();
  if (!nubeConfig) {
    mostrarErrorReset('La nube no está configurada en este dispositivo.');
    limpiarHashUrl();
    return;
  }

  const form = $('#reset-form');
  const errorEl = $('#reset-error');
  const intro = $('#reset-intro');
  if (errorEl) errorEl.textContent = '';
  if (intro) intro.textContent = 'Escribe tu nueva contraseña para Clara (mínimo 8 caracteres).';
  if (form) form.classList.remove('hidden');
  $('#reset-password').value = '';
  $('#reset-password2').value = '';
  const btn = $('#reset-guardar');
  if (btn) { btn.disabled = false; btn.textContent = 'Guardar contraseña'; }
  $('#reset-dialog').classList.remove('hidden');
  setTimeout(() => $('#reset-password').focus(), 0);
}

async function manejarResetPassword(e) {
  e.preventDefault();
  const errorEl = $('#reset-error');
  if (errorEl) errorEl.textContent = '';
  const pass = $('#reset-password').value;
  const pass2 = $('#reset-password2').value;

  if (!recuperacionTokens || !recuperacionTokens.accessToken) {
    if (errorEl) errorEl.textContent = 'El enlace de recuperación no es válido o expiró. Solicita uno nuevo.';
    return;
  }
  if (pass.length < 8) {
    if (errorEl) errorEl.textContent = 'La contraseña debe tener al menos 8 caracteres.';
    return;
  }
  if (pass !== pass2) {
    if (errorEl) errorEl.textContent = 'Las contraseñas no coinciden.';
    return;
  }

  const btn = $('#reset-guardar');
  if (btn) { btn.disabled = true; btn.textContent = 'Guardando…'; }
  try {
    const cfg = nubeConfig || await cargarConfigNube();
    if (!cfg) throw new Error('La nube no está configurada en este dispositivo.');
    await restablecerPasswordNube(cfg, recuperacionTokens.accessToken, pass);
    recuperacionTokens = null;
    $('#reset-form').classList.add('hidden');
    const intro = $('#reset-intro');
    if (intro) intro.textContent = 'Contraseña actualizada. Ya puedes iniciar sesión con tu nueva contraseña.';
    limpiarHashUrl();
    showToast('Contraseña actualizada');
  } catch (err) {
    if (errorEl) errorEl.textContent = err.message || 'No se pudo cambiar la contraseña.';
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Guardar contraseña'; }
  }
}

// ============================================================================
// Estado de la UI
// ============================================================================

let vistaActual = 'dashboard';
let mesActual = mesDe(hoyLocal());
let mesIngresos = mesDe(hoyLocal());
let mesEgresos = mesDe(hoyLocal());
let filtroCategoriaIngresos = '';
let filtroCategoriaEgresos = '';
let filtroEstadoPendientes = 'pendiente';
let editandoIngresoId = null;
let editandoEgresoId = null;
let editandoPendienteId = null;
let editandoFondoId = null;
let fondoMovActual = null; // { fondoId, tipo: 'abono' | 'retiro' } mientras el diálogo está abierto
let imagenVueloActual = null; // data URL comprimida de la captura seleccionada para una cotización
let editandoMedidaId = null;
let opcionesMenuTarget = null; // { id, tipo }
let quickTipo = 'egreso';
let quickCategoriaId = null;
let quickPersona = 'comun';

const escaparHTML = (valor) => String(valor ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

// ============================================================================
// Referencias DOM
// ============================================================================

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

// ============================================================================
// Inicialización
// ============================================================================

function init() {
  datos = cargar();

  conectarImportacion();

  if (modoRecuperacion) {
    mostrarRecuperacion(modoRecuperacion);
    return;
  }

  if (!datos || !datos.configuracion || !datos.configuracion.moneda) {
    // Primer uso: mostrar onboarding
    mostrarOnboarding();
    return;
  }

  arrancarApp();
}

/**
 * Deja la app lista después de cargar, crear o recuperar los datos.
 */
function arrancarApp() {
  aplicarTema(datos.configuracion.tema);

  $('#onboarding').classList.add('hidden');
  $('#recovery-screen').classList.add('hidden');
  $('#app').classList.remove('hidden');
  $('#demo-banner').classList.toggle('hidden', !modoDemo);

  // Persistir la migración ya validada; la copia previa ya quedó guardada.
  if (migracionPendiente) {
    guardar(datos);
    migracionPendiente = false;
  }

  // Auto-registro de recurrentes (solo con datos reales)
  if (!modoDemo) {
    const hoy = hoyLocal();
    const resultado = generarRecurrentesPendientes(datos, hoy);
    if (resultado.generados > 0) {
      datos = resultado.datos;
      guardar(datos);
      mostrarRecurrentesToast(resultado.generados);
    }
  }

  renderizar();
  conectarEventos();

  if (!modoDemo) {
    solicitarPersistencia();
    mostrarRecordatorioRespaldo();
  } else {
    $('#backup-reminder').classList.add('hidden');
  }

  actualizarEstadoRespaldo();

  if (!modoDemo) iniciarNube();
}

function solicitarPersistencia() {
  if (navigator.storage && typeof navigator.storage.persist === 'function') {
    navigator.storage.persist().catch(() => { /* el navegador puede negarlo */ });
  }
}

function mostrarRecordatorioRespaldo() {
  const el = document.getElementById('backup-reminder');
  if (!el || !datos) return;

  if (modoDemo) {
    el.classList.add('hidden');
    return;
  }

  const movimientos = (datos.ingresos?.length || 0) + (datos.egresos?.length || 0) +
    (datos.pendientes?.length || 0);
  if (movimientos === 0) {
    el.classList.add('hidden');
    return;
  }

  let omitido = null;
  try { omitido = localStorage.getItem(RESPALDO_OMITIDO_KEY); } catch (_) { /* ignorar */ }
  if (omitido && new Date(omitido).getTime() > Date.now()) return;

  let ultimo = null;
  try { ultimo = localStorage.getItem(RESPALDO_KEY); } catch (_) { /* ignorar */ }
  if (necesitaRespaldo(ultimo)) el.classList.remove('hidden');
}

// ============================================================================
// Recuperación de datos
// ============================================================================

function mostrarRecuperacion(resultado) {
  const screen = $('#recovery-screen');
  screen.classList.remove('hidden');

  const titulo = $('#recovery-title');
  const mensaje = $('#recovery-message');

  if (resultado.estado === 'futuro') {
    titulo.textContent = 'Tus datos son de una versión más nueva';
    mensaje.textContent = 'Clara no los abrió para no dañarlos. Actualiza la aplicación o restaura una copia anterior.';
  } else if (resultado.estado === 'error') {
    titulo.textContent = 'No se pudieron abrir tus datos';
    mensaje.textContent = resultado.error || 'No hay espacio para actualizar los datos con seguridad.';
  } else {
    titulo.textContent = 'No se pudieron leer tus datos';
    mensaje.textContent = 'El archivo guardado está dañado o incompleto. Restaura la última copia interna o importa un respaldo.';
  }

  const btnRestaurar = $('#recovery-restore');
  const info = infoSnapshot(localStorage);
  if (haySnapshot(localStorage)) {
    btnRestaurar.classList.remove('hidden');
    $('#recovery-snapshot-info').textContent = info
      ? `Copia del ${new Date(info.fecha).toLocaleDateString('es')} con ${info.registros} registros.`
      : 'Hay una copia interna disponible.';
  } else {
    btnRestaurar.classList.add('hidden');
    $('#recovery-snapshot-info').textContent = '';
  }

  if (!screen.dataset.listo) {
    conectarRecuperacion();
    screen.dataset.listo = '1';
  }

  // Llevar el foco a la acción principal, sin saltar al botón oculto.
  const foco = haySnapshot(localStorage) ? $('#recovery-restore') : $('#recovery-import');
  if (foco) setTimeout(() => foco.focus(), 0);
}

function conectarRecuperacion() {
  $('#recovery-restore').addEventListener('click', () => {
    const resultado = restaurarSnapshot(localStorage);
    if (!resultado.ok) {
      showToast(resultado.error || 'No se pudo restaurar la copia.');
      return;
    }
    modoRecuperacion = null;
    datos = resultado.datos;
    arrancarApp();
    showToast('Copia anterior restaurada');
  });

  $('#recovery-import').addEventListener('click', () => {
    $('#import-file').click();
  });

  $('#recovery-fresh').addEventListener('click', () => {
    $('#recovery-fresh-confirm').classList.remove('hidden');
  });
  $('#recovery-fresh-no').addEventListener('click', () => {
    $('#recovery-fresh-confirm').classList.add('hidden');
  });
  $('#recovery-fresh-yes').addEventListener('click', () => {
    const locale = navigator.language || 'es-MX';
    const moneda = locale.startsWith('en') ? 'USD' : locale.startsWith('fr') ? 'EUR' : 'MXN';
    datos = crearDatosVacios(moneda);
    modoRecuperacion = null;
    guardar(datos);
    arrancarApp();
    showToast('Datos nuevos creados');
  });
}

function importarEnRecuperacion(file) {
  const reader = new FileReader();
  reader.onload = async (e) => {
    const resultado = await verificarIntegridadRespaldo(e.target.result);
    if (!resultado.valido) {
      showToast(`Error: ${resultado.error}`);
      return;
    }

    datos = migrar(resultado.datos);
    if (!guardar(datos)) return;

    modoRecuperacion = null;
    arrancarApp();
    showToast('Respaldo importado');
  };
  reader.readAsText(file);
}

// ============================================================================
// Onboarding
// ============================================================================

function mostrarOnboarding() {
  const onboarding = $('#onboarding');
  onboarding.classList.remove('hidden');

  // Sugerir moneda según locale del navegador
  const locale = navigator.language || 'es-MX';
  const monedaSelect = $('#moneda-select');
  if (locale.startsWith('en')) monedaSelect.value = 'USD';
  else if (locale.startsWith('pt')) monedaSelect.value = 'ARS';
  else if (locale.startsWith('fr')) monedaSelect.value = 'EUR';
  else monedaSelect.value = 'MXN';

  $('#onboarding-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const moneda = monedaSelect.value;
    modoDemo = false;
    datos = crearDatosVacios(moneda);
    guardar(datos);
    onboarding.classList.add('hidden');
    arrancarApp();
  });

  $('#demo-btn').addEventListener('click', () => {
    modoDemo = true;
    datos = crearDatosDemo(monedaSelect.value, hoyLocal());
    onboarding.classList.add('hidden');
    arrancarApp();
    showToast('Estás viendo un ejemplo: nada se guarda');
  });
}

// ============================================================================
// Navegación
// ============================================================================

function cambiarVista(vista) {
  vistaActual = vista;

  // Actualizar tabs
  $$('.nav-tab').forEach((tab) => {
    tab.classList.toggle('active', tab.dataset.view === vista);
  });

  // Mostrar/ocultar vistas
  $$('.view').forEach((view) => {
    view.classList.toggle('active', view.id === `view-${vista}`);
  });

  renderizar();
}

// ============================================================================
// Renderizado
// ============================================================================

function renderizar() {
  if (!datos) return;

  const moneda = datos.configuracion.moneda;

  if (vistaActual === 'dashboard') renderizarDashboard(moneda);
  else if (vistaActual === 'ingresos') renderizarIngresos(moneda);
  else if (vistaActual === 'egresos') renderizarEgresos(moneda);
  else if (vistaActual === 'fondos') renderizarFondos(moneda);
  else if (vistaActual === 'pendientes') renderizarPendientes();
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

function renderizarDashboard(moneda) {
  const hoy = hoyLocal();

  // Título del mes
  $('#month-title').textContent = nombreMes(mesActual);

  // Balance
  const balance = balanceMensual(datos.ingresos, datos.egresos, mesActual);
  $('#balance-ingresos').textContent = formatearMonto(balance.totalIngresos, moneda);
  $('#balance-egresos').textContent = formatearMonto(balance.totalEgresos, moneda);

  const neto = balance.balance;
  const netoEl = $('#balance-neto');
  const totalContainer = $('#balance-total-container');

  if (neto > 0) {
    netoEl.textContent = formatearMonto(neto, moneda);
    totalContainer.className = 'balance-total positive';
  } else if (neto < 0) {
    netoEl.textContent = '−' + formatearMonto(Math.abs(neto), moneda);
    totalContainer.className = 'balance-total negative';
  } else {
    netoEl.textContent = formatearMonto(0, moneda);
    totalContainer.className = 'balance-total zero';
  }

  // Resumen por persona del mes
  renderizarPersonas(moneda);

  // Tarjeta del Plan 2027
  renderizarPlanDashboard(moneda);

  // Gastos por categoría usando resumenPresupuestos
  const resumen = resumenPresupuestos(
    datos.egresos, mesActual, datos.categoriasEgresos, datos.presupuestos
  ).filter((r) => r.gasto > 0);

  const budgetList = $('#budget-list');
  const budgetEmpty = $('#budget-empty');

  if (resumen.length === 0) {
    budgetList.innerHTML = '';
    budgetEmpty.classList.remove('hidden');
  } else {
    budgetEmpty.classList.add('hidden');
    budgetList.innerHTML = resumen.map((r) => {
      const porcentaje = r.presupuesto ? Math.min(r.porcentaje, 100) : 0;
      const claseBarra = r.alerta.color === 'verde' ? 'ok' : r.alerta.color === 'amarillo' ? 'warning' : r.alerta.color === 'naranja' ? 'warning' : 'danger';
      const claseNivel = r.alerta.color === 'verde' ? 'ok' : r.alerta.color === 'amarillo' ? 'warning' : r.alerta.color === 'naranja' ? 'warning' : 'danger';
      const restanteTexto = r.presupuesto
        ? (r.restante >= 0 ? 'Restante: ' + formatearMonto(r.restante, moneda) : 'Excedido por ' + formatearMonto(Math.abs(r.restante), moneda))
        : '';

      return `
        <div class="budget-item">
          <div class="budget-item-header">
            <div class="budget-item-name">
              <span class="budget-item-dot" style="background-color:${escaparHTML(r.categoriaColor)}"></span>
              ${escaparHTML(r.categoriaNombre)}
            </div>
            <div class="budget-item-amounts">
              <strong>${formatearMonto(r.gasto, moneda)}</strong>
              ${r.presupuesto ? ' de ' + formatearMonto(r.presupuesto, moneda) : ''}
            </div>
          </div>
          ${r.presupuesto ? `
            <div class="budget-bar-container">
              <div class="budget-bar ${claseBarra}" style="width:${porcentaje}%"></div>
            </div>
            <div class="budget-item-status">
              <span class="budget-item-level ${claseNivel}">${r.alerta.etiqueta}</span>
              <span class="budget-item-remaining">${restanteTexto}</span>
            </div>
          ` : ''}
          <button class="budget-item-edit" data-cat-id="${escaparHTML(r.categoriaId)}" aria-label="Editar presupuesto ${escaparHTML(r.categoriaNombre)}">✏️</button>
        </div>
      `;
    }).join('');
  }

  // Próximos pendientes
  const pendientesProximos = ordenarPendientes(
    datos.pendientes.filter((p) => p.estado === 'pendiente'),
    hoy
  ).slice(0, 5);

  const upcomingList = $('#upcoming-list');
  const upcomingEmpty = $('#upcoming-empty');

  if (pendientesProximos.length === 0) {
    upcomingList.innerHTML = '';
    upcomingEmpty.classList.remove('hidden');
  } else {
    upcomingEmpty.classList.add('hidden');
    upcomingList.innerHTML = pendientesProximos.map((p) => {
      const fechaTexto = p.fechaLimite ? formatearFecha(p.fechaLimite) : 'Sin fecha';
      return `<li>
        <span>${escaparHTML(p.titulo)}</span>
        <span class="upcoming-date">${fechaTexto}</span>
      </li>`;
    }).join('');
  }

  // Próximos recurrentes (7 días)
  const proximos = proximasOcurrencias(datos.reglasRecurrentes, hoy, 7);
  const recList = $('#recurrentes-proximos-list');
  const recEmpty = $('#recurrentes-proximos-empty');

  if (proximos.length === 0) {
    recList.innerHTML = '';
    recEmpty.classList.remove('hidden');
  } else {
    recEmpty.classList.add('hidden');
    recList.innerHTML = proximos.map((p) => {
      const esEgreso = p.tipo === 'egreso';
      const cats = esEgreso ? datos.categoriasEgresos : datos.categoriasIngresos;
      const cat = cats.find((c) => c.id === p.categoriaId);
      const catNombre = cat ? cat.nombre : '';
      const signo = esEgreso ? '−' : '+';
      return `<li>
        <span>${escaparHTML(p.nota || catNombre)} · ${etiquetaPersona(p.persona)}</span>
        <span class="upcoming-amount ${esEgreso ? 'expense' : 'income'}">${signo}${formatearMonto(p.monto, moneda)}</span>
        <span class="upcoming-date">${formatearFecha(p.fecha)}</span>
      </li>`;
    }).join('');
  }

  // Estado vacío del dashboard
  const tieneDatos = datos.ingresos.length > 0 || datos.egresos.length > 0;
  $('#dashboard-empty').classList.toggle('hidden', tieneDatos);

  // Fondos en el dashboard
  renderizarFondosDashboard(moneda);

  // Cierre semanal (solo lectura)
  renderizarSemana(moneda, hoy);
}

function renderizarPersonas(moneda) {
  const cont = $('#personas-resumen');
  if (!cont) return;

  const filas = resumenPorPersona(datos, mesActual);
  cont.innerHTML = filas.map((p) => {
    const balance = p.balance;
    const balanceTexto = balance < 0
      ? '−' + formatearMonto(Math.abs(balance), moneda)
      : formatearMonto(balance, moneda);
    return `
      <div class="persona-card persona-${p.persona}">
        <span class="persona-name">${p.nombre}</span>
        <span class="persona-row"><span>Ingresos</span><strong class="persona-income">${formatearMonto(p.ingresos, moneda)}</strong></span>
        <span class="persona-row"><span>Egresos</span><strong class="persona-expense">${formatearMonto(p.egresos, moneda)}</strong></span>
        <span class="persona-row persona-balance ${balance < 0 ? 'negative' : 'positive'}"><span>Balance</span><strong>${balanceTexto}</strong></span>
      </div>
    `;
  }).join('');
}

function renderizarSemana(moneda, hoy) {
  const r = resumenSemanal(datos, hoy);
  $('#week-range').textContent = `${formatearFecha(r.desde)} – ${formatearFecha(r.hasta)}`;

  const conDatos = !r.vacia;
  $('#week-content').classList.toggle('hidden', !conDatos);
  $('#week-empty').classList.toggle('hidden', conDatos);
  if (!conDatos) return;

  $('#week-ingresos').textContent = formatearMonto(r.actual.ingresos, moneda);
  $('#week-egresos').textContent = formatearMonto(r.actual.egresos, moneda);

  const balanceEl = $('#week-balance');
  if (r.actual.balance < 0) {
    balanceEl.textContent = '−' + formatearMonto(Math.abs(r.actual.balance), moneda);
    balanceEl.className = 'week-value negative';
  } else {
    balanceEl.textContent = formatearMonto(r.actual.balance, moneda);
    balanceEl.className = 'week-value positive';
  }

  const hayAnterior = r.anterior.movimientos > 0;
  aplicarDelta('#week-delta-ingresos', r.diferencia.ingresos, hayAnterior, moneda);
  aplicarDelta('#week-delta-egresos', r.diferencia.egresos, hayAnterior, moneda, true);
  aplicarDelta('#week-delta-balance', r.diferencia.balance, hayAnterior, moneda);

  const top = $('#week-top');
  if (r.topCategorias.length === 0) {
    top.innerHTML = '';
  } else {
    top.innerHTML = `<p class="week-subtitle">En qué se fue</p>` + r.topCategorias.map((c) => `
      <div class="week-top-row">
        <span class="budget-item-dot" style="background-color:${escaparHTML(c.color)}"></span>
        <span class="week-top-name">${escaparHTML(c.nombre)}</span>
        <span class="week-top-amount">${formatearMonto(c.total, moneda)}</span>
      </div>
    `).join('');
  }

  const alertas = $('#week-budgets');
  if (r.presupuestosAlerta.length === 0) {
    alertas.textContent = '';
  } else {
    const primeras = r.presupuestosAlerta.slice(0, 2)
      .map((p) => `${p.categoriaNombre} al ${p.porcentaje} %`);
    const extra = r.presupuestosAlerta.length > 2 ? ` y ${r.presupuestosAlerta.length - 2} más` : '';
    alertas.textContent = `Presupuestos: ${primeras.join(', ')}${extra}.`;
  }
}

function aplicarDelta(selector, valor, hayAnterior, moneda, invertir = false) {
  const el = $(selector);
  if (!el) return;

  if (!hayAnterior) {
    el.textContent = 'Sin semana anterior';
    el.className = 'week-delta neutral';
    return;
  }
  if (valor === 0) {
    el.textContent = 'Igual que la anterior';
    el.className = 'week-delta neutral';
    return;
  }

  const bueno = invertir ? valor < 0 : valor > 0;
  el.textContent = `${valor > 0 ? '▲' : '▼'} ${formatearMonto(Math.abs(valor), moneda)} vs. anterior`;
  el.className = `week-delta ${bueno ? 'good' : 'bad'}`;
}

// ---------------------------------------------------------------------------
// Ingresos
// ---------------------------------------------------------------------------

function renderizarIngresos(moneda) {
  // Título del mes
  $('#ingresos-month-title').textContent = nombreMes(mesIngresos);

  // Llenar categorías del formulario
  const catSelect = $('#ingreso-categoria');
  catSelect.innerHTML = datos.categoriasIngresos.map((c) =>
    `<option value="${escaparHTML(c.id)}">${escaparHTML(c.nombre)}</option>`
  ).join('');

  // Llenar filtro de categorías
  const filtroSelect = $('#ingresos-filtro-categoria');
  const valorActual = filtroSelect.value;
  filtroSelect.innerHTML = '<option value="">Todas las categorías</option>' +
    datos.categoriasIngresos.map((c) =>
      `<option value="${escaparHTML(c.id)}">${escaparHTML(c.nombre)}</option>`
    ).join('');
  filtroSelect.value = valorActual || '';

  // Filtrar
  const filtrados = filtrarIngresos(datos.ingresos, mesIngresos, filtroCategoriaIngresos);
  const lista = $('#ingresos-list');
  const empty = $('#ingresos-empty');

  if (filtrados.length === 0) {
    lista.innerHTML = '';
    empty.classList.remove('hidden');
  } else {
    empty.classList.add('hidden');
    // Ordenar por fecha descendente
    const ordenados = [...filtrados].sort((a, b) => compararFechas(b.fecha, a.fecha));
    lista.innerHTML = ordenados.map((ing) => {
      const cat = datos.categoriasIngresos.find((c) => c.id === ing.categoriaId);
      const catNombre = cat ? cat.nombre : '';
      const catColor = cat ? cat.color : '#757575';
      const persona = normalizarPersona(ing.persona);
      return `
        <li class="entry-item">
          <div class="entry-item-amount income">+${formatearMonto(ing.monto, moneda)}</div>
          <div class="entry-item-details">
            <span class="entry-item-category" style="background-color:${escaparHTML(catColor)}22;color:${escaparHTML(catColor)}">${escaparHTML(catNombre)}</span>
            <span class="entry-item-persona persona-${persona}">${etiquetaPersona(persona)}</span>
            ${ing.fondoMovimientoId ? '<span class="entry-item-fondo">Fondo</span>' : ''}
            ${ing.nota ? `<span class="entry-item-note">${escaparHTML(ing.nota)}</span>` : ''}
            <span class="entry-item-date">${formatearFecha(ing.fecha)}</span>
          </div>
          <div class="entry-item-actions">
            <button class="btn-icon" data-ingreso-menu="${ing.id}" aria-label="Opciones">⋮</button>
          </div>
        </li>
      `;
    }).join('');
  }
}

// ---------------------------------------------------------------------------
// Egresos
// ---------------------------------------------------------------------------

function renderizarEgresos(moneda) {
  // Título del mes
  $('#egresos-month-title').textContent = nombreMes(mesEgresos);

  // Llenar categorías del formulario
  const catSelect = $('#egreso-categoria');
  catSelect.innerHTML = datos.categoriasEgresos.map((c) =>
    `<option value="${escaparHTML(c.id)}">${escaparHTML(c.nombre)}</option>`
  ).join('');

  // Llenar filtro de categorías
  const filtroSelect = $('#egresos-filtro-categoria');
  const valorActual = filtroSelect.value;
  filtroSelect.innerHTML = '<option value="">Todas las categorías</option>' +
    datos.categoriasEgresos.map((c) =>
      `<option value="${escaparHTML(c.id)}">${escaparHTML(c.nombre)}</option>`
    ).join('');
  filtroSelect.value = valorActual || '';

  // Filtrar
  const filtrados = filtrarEgresos(datos.egresos, mesEgresos, filtroCategoriaEgresos);
  const lista = $('#egresos-list');
  const empty = $('#egresos-empty');

  if (filtrados.length === 0) {
    lista.innerHTML = '';
    empty.classList.remove('hidden');
  } else {
    empty.classList.add('hidden');
    const ordenados = [...filtrados].sort((a, b) => compararFechas(b.fecha, a.fecha));
    lista.innerHTML = ordenados.map((egr) => {
      const cat = datos.categoriasEgresos.find((c) => c.id === egr.categoriaId);
      const catNombre = cat ? cat.nombre : '';
      const catColor = cat ? cat.color : '#757575';
      const persona = normalizarPersona(egr.persona);
      return `
        <li class="entry-item">
          <div class="entry-item-amount expense">−${formatearMonto(egr.monto, moneda)}</div>
          <div class="entry-item-details">
            <span class="entry-item-category" style="background-color:${escaparHTML(catColor)}22;color:${escaparHTML(catColor)}">${escaparHTML(catNombre)}</span>
            <span class="entry-item-persona persona-${persona}">${etiquetaPersona(persona)}</span>
            ${egr.fondoMovimientoId ? '<span class="entry-item-fondo">Fondo</span>' : ''}
            ${egr.nota ? `<span class="entry-item-note">${escaparHTML(egr.nota)}</span>` : ''}
            <span class="entry-item-date">${formatearFecha(egr.fecha)}</span>
          </div>
          <div class="entry-item-actions">
            <button class="btn-icon" data-egreso-menu="${egr.id}" aria-label="Opciones">⋮</button>
          </div>
        </li>
      `;
    }).join('');
  }
}

// ---------------------------------------------------------------------------
// Pendientes
// ---------------------------------------------------------------------------

function renderizarPendientes() {
  const hoy = hoyLocal();
  const moneda = datos.configuracion.moneda;

  // Nuevas secciones del Plan
  renderizarPlanSeccion(moneda);
  renderizarVuelos();
  renderizarSalud();
  renderizarViaje();

  // Filtrar
  let filtrados = datos.pendientes;
  if (filtroEstadoPendientes !== 'todas') {
    filtrados = filtrarPendientes(filtrados, filtroEstadoPendientes);
  }

  const ordenados = ordenarPendientes(filtrados, hoy);
  const lista = $('#pendientes-list');
  const empty = $('#pendientes-empty');

  if (ordenados.length === 0) {
    lista.innerHTML = '';
    empty.classList.remove('hidden');
  } else {
    empty.classList.add('hidden');
    lista.innerHTML = ordenados.map((p) => {
      const esPendiente = p.estado === 'pendiente';
      const fechaTexto = p.fechaLimite ? formatearFecha(p.fechaLimite) : 'Sin fecha';
      return `
        <li class="entry-item ${esPendiente ? '' : 'completed'}">
          <button class="entry-item-checkbox ${esPendiente ? '' : 'checked'}"
                  data-pendiente-check="${p.id}"
                  aria-label="${esPendiente ? 'Marcar completada' : 'Marcar pendiente'}">
            ${esPendiente ? '' : '✓'}
          </button>
          <div class="entry-item-details">
            <span class="entry-item-note" style="font-size:var(--font-size-base);color:var(--color-text)">${escaparHTML(p.titulo)}</span>
            <span class="entry-item-date">${fechaTexto}</span>
            ${p.nota ? `<span class="entry-item-note">${escaparHTML(p.nota)}</span>` : ''}
          </div>
          <div class="entry-item-actions">
            <button class="btn-icon" data-pendiente-menu="${p.id}" aria-label="Opciones">⋮</button>
          </div>
        </li>
      `;
    }).join('');
  }
}

// ---------------------------------------------------------------------------
// Fondos
// ---------------------------------------------------------------------------

function tarjetaFondo(f, moneda, compacta = false) {
  const cat = datos.categoriasEgresos.find((c) => c.id === f.categoriaId);
  const catNombre = cat ? cat.nombre : 'Sin categoría';
  const catColor = cat ? cat.color : '#757575';
  const faltanteTexto = f.completo ? '¡Meta cumplida!' : 'Faltan ' + formatearMonto(f.faltante, moneda);
  let metaTexto = '';
  if (f.fechaObjetivo) {
    metaTexto = `Meta: ${formatearFecha(f.fechaObjetivo)}`;
    if (!f.completo && f.mesesRestantes > 0) {
      metaTexto += ` · ${f.mesesRestantes} ${f.mesesRestantes === 1 ? 'mes' : 'meses'} · sugerido ${formatearMonto(f.sugeridoMensual, moneda)}/mes`;
    }
  } else if (!f.completo) {
    metaTexto = 'Sin fecha meta';
  }
  const idSeguro = escaparHTML(f.id);
  const sinSaldo = f.actual <= 0;
  const desglose = (f.abonos || f.retiros)
    ? `Abonos ${formatearMonto(f.abonos || 0, moneda)} · Retiros ${formatearMonto(f.retiros || 0, moneda)}`
    : '';

  const botonesMov = `
    <div class="fondo-actions fondo-actions-mov">
      <button type="button" class="btn btn-primary btn-sm" data-fondo-abonar="${idSeguro}">+ Abonar</button>
      <button type="button" class="btn btn-secondary btn-sm" data-fondo-retirar="${idSeguro}" ${sinSaldo ? 'disabled' : ''}>− Retirar</button>
      <button type="button" class="btn btn-secondary btn-sm" data-fondo-hist="${idSeguro}">Historial${f.movimientos ? ` (${f.movimientos})` : ''}</button>
    </div>`;

  return `
    <div class="fondo-card ${compacta ? 'fondo-card-compacta' : ''}">
      <div class="fondo-head">
        <div class="fondo-title">
          <strong>${escaparHTML(f.nombre)}</strong>
          <span class="entry-item-category" style="background-color:${escaparHTML(catColor)}22;color:${escaparHTML(catColor)}">${escaparHTML(catNombre)}</span>
        </div>
        <span class="fondo-pct">${f.porcentaje}%</span>
      </div>
      <div class="budget-bar-container">
        <div class="budget-bar ok" style="width:${f.porcentaje}%"></div>
      </div>
      <div class="fondo-stats">
        <span><strong>${formatearMonto(f.actual, moneda)}</strong> de ${formatearMonto(f.objetivo, moneda)}</span>
        <span>${faltanteTexto}</span>
      </div>
      ${metaTexto ? `<p class="fondo-meta">${metaTexto}</p>` : ''}
      ${desglose ? `<p class="fondo-meta">${desglose}</p>` : ''}
      ${f.enConflicto > 0 ? `<p class="fondo-meta fondo-meta-alerta">Hay ${f.enConflicto} movimiento${f.enConflicto === 1 ? '' : 's'} en conflicto que no ${f.enConflicto === 1 ? 'suma' : 'suman'} al saldo. Revisa el historial para elegir una versión.</p>` : ''}
      ${f.nota ? `<p class="fondo-nota">${escaparHTML(f.nota)}</p>` : ''}
      ${botonesMov}
      ${compacta ? '' : `
        <div class="fondo-actions">
          <button type="button" class="btn btn-link btn-sm" data-fondo-edit="${idSeguro}">Editar</button>
          <button type="button" class="btn btn-link btn-sm" data-fondo-delete="${idSeguro}">Eliminar fondo</button>
        </div>
      `}
    </div>
  `;
}

function renderizarFondosDashboard(moneda) {
  const cont = $('#fondos-dashboard-list');
  const vacio = $('#fondos-dashboard-empty');
  if (!cont || !vacio) return;

  const fondos = calcularFondos(datos, hoyLocal());
  if (fondos.length === 0) {
    cont.innerHTML = '';
    vacio.classList.remove('hidden');
    return;
  }
  vacio.classList.add('hidden');
  cont.innerHTML = fondos.map((f) => tarjetaFondo(f, moneda, true)).join('');
}

function renderizarFondos(moneda) {
  const select = $('#fondo-categoria');
  if (select) {
    const valorPrevio = select.value;
    select.innerHTML = datos.categoriasEgresos.map((c) =>
      `<option value="${c.id}">${escaparHTML(c.nombre)}</option>`
    ).join('');
    if (valorPrevio && datos.categoriasEgresos.some((c) => c.id === valorPrevio)) {
      select.value = valorPrevio;
    }
  }

  const fondos = calcularFondos(datos, hoyLocal());
  const lista = $('#fondos-list');
  const vacio = $('#fondos-empty');
  if (fondos.length === 0) {
    lista.innerHTML = '';
    vacio.classList.remove('hidden');
  } else {
    vacio.classList.add('hidden');
    lista.innerHTML = fondos.map((f) => tarjetaFondo(f, moneda)).join('');
  }
}

function abrirFormFondo(editId = null) {
  const form = $('#fondo-form');
  const select = $('#fondo-categoria');
  select.innerHTML = datos.categoriasEgresos.map((c) =>
    `<option value="${c.id}">${escaparHTML(c.nombre)}</option>`
  ).join('');

  if (editId) {
    const fondo = (datos.fondos || []).find((f) => f.id === editId);
    if (!fondo) return;
    editandoFondoId = editId;
    $('#fondo-id').value = fondo.id;
    $('#fondo-nombre').value = fondo.nombre;
    select.value = fondo.categoriaId;
    $('#fondo-saldo').value = fondo.saldoInicial ? (fondo.saldoInicial / 100).toString() : '';
    $('#fondo-objetivo').value = (fondo.objetivo / 100).toString();
    $('#fondo-fecha').value = fondo.fechaObjetivo || '';
    $('#fondo-nota').value = fondo.nota || '';
  } else {
    editandoFondoId = null;
    $('#fondo-id').value = '';
    $('#fondo-nombre').value = '';
    const vinculadas = new Set((datos.fondos || []).map((f) => f.categoriaId));
    const candidata = datos.categoriasEgresos.find((c) => /ahorro/i.test(c.nombre) && !vinculadas.has(c.id))
      || datos.categoriasEgresos.find((c) => !vinculadas.has(c.id))
      || datos.categoriasEgresos[0];
    select.value = candidata ? candidata.id : '';
    $('#fondo-saldo').value = '';
    $('#fondo-objetivo').value = '';
    $('#fondo-fecha').value = '';
    $('#fondo-nota').value = '';
  }

  form.classList.remove('hidden');
  $('#fondo-nombre').focus();
}

function manejarFormFondo(e) {
  e.preventDefault();

  const nombre = $('#fondo-nombre').value.trim();
  const categoriaId = $('#fondo-categoria').value;
  const objetivo = aCentavos($('#fondo-objetivo').value);
  const saldoTexto = $('#fondo-saldo').value.trim();
  const saldo = (saldoTexto === '' || saldoTexto === '0') ? 0 : aCentavos(saldoTexto);
  const fechaObjetivo = $('#fondo-fecha').value;
  const nota = $('#fondo-nota').value.trim();

  if (!nombre) { showToast('Ponle nombre al fondo.'); return; }
  if (!categoriaId) { showToast('Elige una categoría.'); return; }
  if (!objetivo) { showToast('La meta debe ser un monto mayor a 0.'); return; }
  if (saldo === null) { showToast('El saldo inicial no es válido.'); return; }

  const duplicado = (datos.fondos || []).some((f) => f.categoriaId === categoriaId && f.id !== editandoFondoId);
  if (duplicado) {
    showToast('Esa categoría ya está vinculada a otro fondo.');
    return;
  }

  try {
    if (editandoFondoId) {
      const idx = datos.fondos.findIndex((f) => f.id === editandoFondoId);
      if (idx === -1) return;
      datos.fondos[idx] = {
        ...datos.fondos[idx],
        nombre,
        categoriaId,
        saldoInicial: saldo,
        objetivo,
        fechaObjetivo,
        nota,
        actualizadoEn: new Date().toISOString(),
      };
      showToast('Fondo actualizado');
    } else {
      datos.fondos.push(crearFondo({ nombre, categoriaId, saldoInicial: saldo, objetivo, fechaObjetivo, nota }));
      showToast('Fondo creado');
    }
  } catch (err) {
    showToast(err.message);
    return;
  }

  guardar(datos);
  $('#fondo-form').classList.add('hidden');
  editandoFondoId = null;
  renderizar();
}

function confirmarEliminarFondo(id) {
  const fondo = (datos.fondos || []).find((f) => f.id === id);
  if (!fondo) return;

  $('#confirm-title').textContent = '¿Eliminar el fondo?';
  $('#confirm-message').textContent = `Se eliminará «${fondo.nombre}» y su historial de abonos/retiros, junto con los egresos o ingresos que generaron. La categoría y los demás movimientos se conservan.`;
  $('#confirm-dialog').classList.remove('hidden');
  window._confirmCallback = () => {
    const movs = (datos.fondoMovimientos || []).filter((m) => m.fondoId === id);
    for (const m of movs) {
      eliminarVinculadosDeMovimiento(m);
      registrarEliminado('fondoMovimiento', m.id);
    }
    datos.fondoMovimientos = (datos.fondoMovimientos || []).filter((m) => m.fondoId !== id);
    datos.fondos = (datos.fondos || []).filter((f) => f.id !== id);
    registrarEliminado('fondo', id);
    cerrarDialogHistorialFondo();
    guardar(datos);
    renderizar();
    showToast('Fondo eliminado');
  };
}

/**
 * Quita de las listas el egreso o ingreso vinculado a un movimiento de fondo
 * (sin guardar ni renderizar; quien llama decide). Devuelve cuántos quitó.
 */
function eliminarVinculadosDeMovimiento(mov) {
  let quitados = 0;
  if (mov.egresoId && (datos.egresos || []).some((e) => e.id === mov.egresoId)) {
    datos.egresos = datos.egresos.filter((e) => e.id !== mov.egresoId);
    registrarEliminado('egreso', mov.egresoId);
    quitados++;
  }
  if (mov.ingresoId && (datos.ingresos || []).some((i) => i.id === mov.ingresoId)) {
    datos.ingresos = datos.ingresos.filter((i) => i.id !== mov.ingresoId);
    registrarEliminado('ingreso', mov.ingresoId);
    quitados++;
  }
  return quitados;
}

// ---------------------------------------------------------------------------
// Movimientos directos de fondos: abonos y retiros
// ---------------------------------------------------------------------------

function fondoConSaldo(fondoId) {
  return calcularFondos(datos, hoyLocal()).find((f) => f.id === fondoId) || null;
}

function actualizarPreviewFondoMov() {
  const preview = $('#fondo-mov-preview');
  if (!preview || !fondoMovActual) return;
  const errorEl = $('#fondo-mov-error');
  if (errorEl) errorEl.textContent = '';
  const fondo = fondoConSaldo(fondoMovActual.fondoId);
  if (!fondo) { preview.textContent = ''; return; }

  const moneda = datos.configuracion.moneda;
  const centavos = aCentavos($('#fondo-mov-monto').value);
  if (!centavos) {
    preview.textContent = `Saldo actual: ${formatearMonto(fondo.actual, moneda)}`;
    preview.classList.remove('negative');
    return;
  }
  const nuevo = fondoMovActual.tipo === 'retiro' ? fondo.actual - centavos : fondo.actual + centavos;
  preview.textContent = nuevo < 0
    ? `Saldo resultante: ${formatearMonto(nuevo, moneda)} · no puedes retirar más que el saldo actual`
    : `Saldo resultante: ${formatearMonto(nuevo, moneda)}`;
  preview.classList.toggle('negative', nuevo < 0);
}

function abrirDialogFondoMov(fondoId, tipo) {
  const fondo = fondoConSaldo(fondoId);
  if (!fondo) return;
  if (tipo === 'retiro' && fondo.actual <= 0) {
    showToast('El fondo no tiene saldo para retirar.');
    return;
  }
  const esRetiro = tipo === 'retiro';
  fondoMovActual = { fondoId, tipo: esRetiro ? 'retiro' : 'abono' };
  const moneda = datos.configuracion.moneda;
  const cat = datos.categoriasEgresos.find((c) => c.id === fondo.categoriaId);
  const catNombre = cat ? cat.nombre : 'la categoría del fondo';
  $('#fondo-mov-title').textContent = esRetiro ? `Retirar de ${fondo.nombre}` : `Abonar a ${fondo.nombre}`;
  $('#fondo-mov-resumen').textContent = esRetiro
    ? `Saldo actual: ${formatearMonto(fondo.actual, moneda)}. El retiro se registra como ingreso en «Retiro de fondos» y reduce el saldo del fondo; así se ve en Inicio y en tu presupuesto.`
    : `Saldo actual: ${formatearMonto(fondo.actual, moneda)}. El abono se registra como egreso en «${catNombre}» y aumenta el saldo del fondo; así se ve en Inicio y en tu presupuesto.`;
  $('#fondo-mov-monto').value = '';
  $('#fondo-mov-fecha').value = hoyLocal();
  $('#fondo-mov-fecha').max = hoyLocal();
  $('#fondo-mov-persona').value = 'comun';
  $('#fondo-mov-nota').value = '';
  $('#fondo-mov-error').textContent = '';
  $('#fondo-mov-guardar').textContent = esRetiro ? 'Guardar retiro' : 'Guardar abono';
  actualizarPreviewFondoMov();
  $('#fondo-mov-dialog').classList.remove('hidden');
  setTimeout(() => $('#fondo-mov-monto').focus(), 0);
}

function cerrarDialogFondoMov() {
  $('#fondo-mov-dialog').classList.add('hidden');
  fondoMovActual = null;
}

function manejarFormFondoMov(e) {
  e.preventDefault();
  if (!fondoMovActual) return;
  const errorEl = $('#fondo-mov-error');
  if (errorEl) errorEl.textContent = '';

  const { fondoId, tipo } = fondoMovActual;
  const fondo = fondoConSaldo(fondoId);
  if (!fondo) { cerrarDialogFondoMov(); return; }

  const error = (msg) => {
    if (errorEl) errorEl.textContent = msg;
    showToast(msg);
  };

  const centavos = aCentavos($('#fondo-mov-monto').value);
  const fecha = $('#fondo-mov-fecha').value;
  const persona = $('#fondo-mov-persona').value;
  const nota = $('#fondo-mov-nota').value.trim();
  const hoy = hoyLocal();

  if (!centavos) { error('Ingresa un monto válido mayor a 0.'); return; }
  if (!fecha) { error('La fecha es obligatoria.'); return; }
  if (fecha > hoy) { error('La fecha no puede estar en el futuro.'); return; }
  if (tipo === 'retiro' && centavos > fondo.actual) {
    error('El retiro no puede ser mayor al saldo actual del fondo.');
    return;
  }

  const notaFinal = nota || (tipo === 'retiro' ? `Retiro de ${fondo.nombre}` : `Aporte a ${fondo.nombre}`);

  try {
    if (tipo === 'retiro') {
      const { movimiento, ingreso } = crearRetiroFondo(datos, {
        fondoId, monto: centavos, fecha, persona, nota: notaFinal,
      });
      datos.fondoMovimientos = datos.fondoMovimientos || [];
      datos.fondoMovimientos.push(movimiento);
      datos.ingresos = datos.ingresos || [];
      datos.ingresos.push(ingreso);
    } else {
      const { movimiento, egreso } = crearAbonoFondo(datos, {
        fondoId, monto: centavos, fecha, persona, nota: notaFinal,
      });
      datos.fondoMovimientos = datos.fondoMovimientos || [];
      datos.fondoMovimientos.push(movimiento);
      datos.egresos = datos.egresos || [];
      datos.egresos.push(egreso);
    }
  } catch (err) {
    error(err.message);
    return;
  }

  const guardado = guardar(datos);
  cerrarDialogFondoMov();
  renderizar();
  showToast(guardado
    ? (tipo === 'retiro' ? 'Retiro registrado' : 'Abono registrado')
    : 'No se pudo guardar. Exporta un respaldo ahora.');
}

function abrirDialogHistorialFondo(fondoId) {
  const fondo = fondoConSaldo(fondoId);
  if (!fondo) return;
  const moneda = datos.configuracion.moneda;
  const cat = datos.categoriasEgresos.find((c) => c.id === fondo.categoriaId);
  const catNombre = cat ? cat.nombre : 'su categoría';
  const todos = (datos.fondoMovimientos || []).filter((m) => m && m.fondoId === fondoId);
  const movs = [...todos].sort((a, b) => {
    const porFecha = compararFechas(b.fecha || '', a.fecha || '');
    if (porFecha !== 0) return porFecha;
    return (b.creadoEn || '').localeCompare(a.creadoEn || '');
  });

  $('#fondo-hist-title').textContent = `Historial · ${fondo.nombre}`;
  let resumen = `Saldo actual: ${formatearMonto(fondo.actual, moneda)} · abonos: ${formatearMonto(fondo.abonos, moneda)} · retiros: ${formatearMonto(fondo.retiros, moneda)} · otros egresos en «${catNombre}»: ${formatearMonto(fondo.aportado, moneda)}.`;
  if (fondo.enConflicto > 0) {
    resumen += ` Hay ${fondo.enConflicto} ${fondo.enConflicto === 1 ? 'copia en conflicto que no suma' : 'copias en conflicto que no suman'} al saldo hasta que elijas una versión.`;
  }
  $('#fondo-hist-resumen').textContent = resumen;

  const lista = $('#fondo-hist-list');
  if (movs.length === 0) {
    lista.innerHTML = `<p class="fondo-hist-vacio">Aún no hay abonos ni retiros en este fondo. Usa «+ Abonar» o «− Retirar» en la tarjeta: cada abono se registra como egreso en «${escaparHTML(catNombre)}» y cada retiro como ingreso en «Retiro de fondos». Los demás egresos de la categoría también suman al saldo, pero se administran desde Egresos.</p>`;
  } else {
    lista.innerHTML = `
      <p class="fondo-hist-nota">Cada abono queda registrado como egreso en «${escaparHTML(catNombre)}» y cada retiro como ingreso en «Retiro de fondos»; así se ve en Inicio sin contarse dos veces. Para corregir uno, elimínalo y crea otro: se eliminará también su egreso o ingreso vinculado.</p>
      <ul class="fondo-hist-items">
        ${movs.map((m) => {
          const esRetiro = m.tipo === 'retiro';
          const esCopia = esCopiaConflicto(m);
          const tieneCopia = !esCopia && todos.some((x) => esCopiaConflicto(x) && x.conflictoDe === m.id);
          const vinculado = esRetiro ? Boolean(m.ingresoId) : Boolean(m.egresoId);
          const textoVinculo = vinculado
            ? `Se ve en ${esRetiro ? 'Ingresos' : 'Egresos'} como «${esRetiro ? 'Retiro de fondos' : escaparHTML(catNombre)}»`
            : 'Movimiento interno (sin egreso/ingreso vinculado)';
          const etiquetas = [
            `<span class="fondo-mov-badge ${esRetiro ? 'retiro' : 'abono'}">${esRetiro ? 'Retiro' : 'Abono'}</span>`,
            esCopia ? '<span class="fondo-mov-badge conflicto">En conflicto · no suma</span>' : '',
            tieneCopia ? '<span class="fondo-mov-badge conflicto">Versión vigente · hay otra en conflicto</span>' : '',
          ].join('');
          const botones = [
            esCopia ? `<button type="button" class="btn btn-link btn-sm" data-fondo-mov-usar="${escaparHTML(m.id)}">Usar esta versión</button>` : '',
            `<button type="button" class="btn btn-link btn-sm" data-fondo-mov-delete="${escaparHTML(m.id)}" aria-label="Eliminar ${esRetiro ? 'retiro' : 'abono'}">Eliminar</button>`,
          ].join('');
          return `<li class="fondo-hist-item ${esCopia ? 'en-conflicto' : ''}">
            <div class="fondo-hist-main">
              ${etiquetas}
              <strong class="fondo-hist-monto ${esRetiro ? 'retiro' : 'abono'}">${esRetiro ? '−' : '+'}${formatearMonto(m.monto, moneda)}</strong>
              <span class="fondo-hist-fecha">${formatearFecha(m.fecha)} · ${escaparHTML(etiquetaPersona(m.persona))}</span>
              ${botones}
            </div>
            ${m.nota ? `<span class="fondo-hist-nota">${escaparHTML(m.nota)}</span>` : ''}
            <span class="fondo-hist-vinculo">${textoVinculo}</span>
          </li>`;
        }).join('')}
      </ul>`;
  }
  $('#fondo-hist-dialog').classList.remove('hidden');
}

function cerrarDialogHistorialFondo() {
  $('#fondo-hist-dialog').classList.add('hidden');
}

function confirmarEliminarMovimientoFondo(id) {
  const mov = (datos.fondoMovimientos || []).find((m) => m.id === id);
  if (!mov) return;
  const fondo = (datos.fondos || []).find((f) => f.id === mov.fondoId);
  const etiqueta = mov.tipo === 'retiro' ? 'retiro' : 'abono';
  const moneda = datos.configuracion.moneda;
  const vinculado = mov.tipo === 'retiro'
    ? (mov.ingresoId ? ' y su ingreso en «Retiro de fondos»' : '')
    : (mov.egresoId ? ' y su egreso en la categoría del fondo' : '');

  $('#confirm-title').textContent = '¿Eliminar el movimiento?';
  $('#confirm-message').textContent = `Se eliminará el ${etiqueta} de ${formatearMonto(mov.monto, moneda)}${fondo ? ` en «${fondo.nombre}»` : ''}${vinculado}. El saldo del fondo y tu presupuesto se recalcularán.`;
  $('#confirm-dialog').classList.remove('hidden');
  window._confirmCallback = () => {
    eliminarVinculadosDeMovimiento(mov);
    datos.fondoMovimientos = (datos.fondoMovimientos || []).filter((m) => m.id !== id);
    registrarEliminado('fondoMovimiento', id);
    guardar(datos);
    renderizar();
    if (!$('#fondo-hist-dialog').classList.contains('hidden')) abrirDialogHistorialFondo(mov.fondoId);
    showToast('Movimiento eliminado');
  };
}

function confirmarUsarMovimientoEnConflicto(id) {
  const copia = (datos.fondoMovimientos || []).find((m) => m.id === id);
  if (!copia || !esCopiaConflicto(copia)) return;
  const moneda = datos.configuracion.moneda;
  const etiqueta = copia.tipo === 'retiro' ? 'retiro' : 'abono';
  $('#confirm-title').textContent = '¿Usar esta versión?';
  $('#confirm-message').textContent = `Se conservará este ${etiqueta} de ${formatearMonto(copia.monto, moneda)} y se eliminará la otra versión del mismo movimiento.`;
  $('#confirm-dialog').classList.remove('hidden');
  window._confirmCallback = () => {
    const originalId = copia.conflictoDe;
    const resuelto = {
      ...copia,
      id: originalId,
      actualizadoEn: new Date().toISOString(),
    };
    delete resuelto.conflicto;
    delete resuelto.conflictoDe;
    datos.fondoMovimientos = (datos.fondoMovimientos || []).filter((m) => m.id !== copia.id && m.id !== originalId);
    datos.fondoMovimientos.push(resuelto);
    // La copia desaparece también en los otros teléfonos.
    registrarEliminado('fondoMovimiento', copia.id);
    guardar(datos);
    renderizar();
    if (!$('#fondo-hist-dialog').classList.contains('hidden')) abrirDialogHistorialFondo(copia.fondoId);
    showToast('Se conservó la versión elegida');
  };
}

// ---------------------------------------------------------------------------
// Plan 2027, salud y checklist del viaje
// ---------------------------------------------------------------------------

function registrarEliminado(tipo, id) {
  datos.eliminados = datos.eliminados || [];
  datos.eliminados.push({ id, tipo, eliminadoEn: new Date().toISOString() });
}

function barraHTML(porcentaje) {
  const pct = Math.max(0, Math.min(100, Number(porcentaje) || 0));
  return `<div class="budget-bar-container"><div class="budget-bar ok" style="width:${pct}%"></div></div>`;
}

function htmlPlanCard(r, moneda) {
  const fondo = r.fondo;
  const bloqueAhorro = r.metaAhorro ? `
    <div class="plan-fila">
      <div class="plan-fila-head">
        <span>Ahorro de ${escaparHTML(nombreMes(mesActual)).toLowerCase()}</span>
        <strong>${r.porcentajeAhorro}%</strong>
      </div>
      ${barraHTML(r.porcentajeAhorro)}
      <p class="plan-detalle">${formatearMonto(r.ahorroMes, moneda)} de ${formatearMonto(r.metaAhorro, moneda)}${r.completoMes ? ' · meta del mes cumplida' : ''}</p>
    </div>` : `<p class="plan-detalle">Sin meta de ahorro definida para ${escaparHTML(nombreMes(mesActual)).toLowerCase()}.</p>`;

  const bloqueFondo = fondo ? `
    <div class="plan-fila">
      <div class="plan-fila-head"><span>${escaparHTML(fondo.nombre)}</span><strong>${fondo.porcentaje}%</strong></div>
      ${barraHTML(fondo.porcentaje)}
      <p class="plan-detalle">${formatearMonto(fondo.actual, moneda)} de ${formatearMonto(fondo.objetivo, moneda)} · ${fondo.completo ? '¡meta cumplida!' : 'faltan ' + formatearMonto(fondo.faltante, moneda)}</p>
    </div>` : '';

  return `${bloqueAhorro}${bloqueFondo}`;
}

function renderizarPlanDashboard(moneda) {
  const cont = $('#plan-dashboard');
  if (!cont) return;
  const r = resumenPlan(datos, mesActual, hoyLocal());
  if (!r) {
    cont.classList.add('hidden');
    cont.innerHTML = '';
    return;
  }
  cont.classList.remove('hidden');
  cont.innerHTML = `
    <div class="section-header">
      <h3>${escaparHTML(r.nombre)}</h3>
      <button type="button" class="btn btn-link" data-goto="pendientes">Ver plan</button>
    </div>
    <div class="plan-card plan-card-compacta">${htmlPlanCard(r, moneda)}</div>
  `;
}

function renderizarPlanSeccion(moneda) {
  const cont = $('#plan-seccion');
  if (!cont) return;
  const r = resumenPlan(datos, mesActual, hoyLocal());
  if (!r) {
    cont.innerHTML = `<div class="plan-card"><p class="plan-detalle">No hay un plan activo. Importa la semilla <code>semilla/plan-2027.json</code> para activar el Plan 2027.</p></div>`;
    return;
  }
  const tramos = (datos.plan.metas || []).map((m) => {
    const fecha = new Date(m.desde + 'T12:00:00');
    const etiqueta = fecha.toLocaleDateString('es-MX', { month: 'short', year: 'numeric' });
    return `${etiqueta}: ${formatearMonto(m.monto, moneda)}`;
  }).join(' · ');

  cont.innerHTML = `
    <div class="section-header"><h3>${escaparHTML(r.nombre)}</h3></div>
    <div class="plan-card">
      ${htmlPlanCard(r, moneda)}
      <p class="plan-tramos">Metas mensuales de ahorro: ${tramos || '—'}</p>
      <p class="plan-nota">El ahorro del mes cuenta los egresos registrados en la categoría del fondo (por ejemplo, «Ahorro Japón») y los hechos con «+ Abonar» en Fondos, menos los retiros. Cada peso cuenta una sola vez.</p>
    </div>
  `;
}

function formatearKg(gr) {
  return (gr / 1000).toFixed(1).replace('.', ',') + ' kg';
}

function formatearDeltaKg(gr) {
  const kg = gr / 1000;
  const signo = kg > 0 ? '+' : kg < 0 ? '−' : '';
  return `${signo}${Math.abs(kg).toFixed(1).replace('.', ',')} kg`;
}

function renderizarSalud() {
  const resumen = $('#salud-resumen');
  const lista = $('#medidas-list');
  const vacio = $('#medidas-empty');
  if (!resumen || !lista || !vacio) return;

  resumen.innerHTML = ['el', 'ella'].map((persona) => {
    const p = calcularProgresoMedidas(datos.medidas || [], persona);
    const nombre = escaparHTML(etiquetaPersona(persona));
    if (p.registros === 0) {
      return `<div class="salud-card persona-${persona}"><strong>${nombre}</strong><span class="salud-sin">Sin registros</span></div>`;
    }
    const peso = p.pesoActualGr !== null
      ? `<b>${formatearKg(p.pesoActualGr)}</b>${p.cambioPesoGr !== null ? ` <span class="salud-cambio">(${formatearDeltaKg(p.cambioPesoGr)} desde el inicio)</span>` : ''}`
      : '—';
    const cintura = p.cinturaActualCm !== null
      ? `<b>${String(p.cinturaActualCm).replace('.', ',')} cm</b>${p.cambioCinturaCm !== null ? ` <span class="salud-cambio">(${p.cambioCinturaCm > 0 ? '+' : ''}${String(p.cambioCinturaCm).replace('.', ',')} cm)</span>` : ''}`
      : '—';
    return `<div class="salud-card persona-${persona}">
      <strong>${nombre}</strong>
      <span>Peso: ${peso}</span>
      <span>Cintura: ${cintura}</span>
    </div>`;
  }).join('');

  const medidas = [...(datos.medidas || [])].sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0));
  if (medidas.length === 0) {
    lista.innerHTML = '';
    vacio.classList.remove('hidden');
    return;
  }
  vacio.classList.add('hidden');
  lista.innerHTML = medidas.map((m) => {
    const persona = m.persona === 'ella' ? 'ella' : 'el';
    const nombre = escaparHTML(etiquetaPersona(persona));
    const partes = [];
    if (typeof m.pesoGr === 'number') partes.push(formatearKg(m.pesoGr));
    if (typeof m.cinturaCm === 'number') partes.push('cintura ' + String(m.cinturaCm).replace('.', ',') + ' cm');
    return `<li class="entry-item">
      <div class="entry-item-details">
        <span class="entry-item-persona persona-${persona}">${nombre}</span>
        <span class="entry-item-note">${partes.join(' · ')}</span>
        <span class="entry-item-date">${formatearFecha(m.fecha)}${m.nota ? ' · ' + escaparHTML(m.nota) : ''}</span>
      </div>
      <div class="entry-item-actions">
        <button type="button" class="btn-icon" data-medida-edit="${m.id}" aria-label="Editar medida">✏️</button>
        <button type="button" class="btn-icon" data-medida-delete="${m.id}" aria-label="Eliminar medida">🗑️</button>
      </div>
    </li>`;
  }).join('');
}

function parsearNumero(texto) {
  const limpio = String(texto || '').trim().replace(',', '.');
  if (!limpio) return null;
  const n = Number(limpio);
  return Number.isFinite(n) ? n : null;
}

function abrirFormMedida(editId = null) {
  const form = $('#medida-form');
  if (editId) {
    const m = (datos.medidas || []).find((x) => x.id === editId);
    if (!m) return;
    editandoMedidaId = editId;
    $('#medida-id').value = m.id;
    $('#medida-fecha').value = m.fecha;
    $('#medida-persona').value = m.persona === 'ella' ? 'ella' : 'el';
    $('#medida-peso').value = typeof m.pesoGr === 'number' ? String(m.pesoGr / 1000) : '';
    $('#medida-cintura').value = typeof m.cinturaCm === 'number' ? String(m.cinturaCm) : '';
    $('#medida-nota').value = m.nota || '';
  } else {
    editandoMedidaId = null;
    $('#medida-id').value = '';
    $('#medida-fecha').value = hoyLocal();
    $('#medida-persona').value = 'el';
    $('#medida-peso').value = '';
    $('#medida-cintura').value = '';
    $('#medida-nota').value = '';
  }
  form.classList.remove('hidden');
  $('#medida-peso').focus();
}

function manejarFormMedida(e) {
  e.preventDefault();
  const fecha = $('#medida-fecha').value;
  const persona = $('#medida-persona').value;
  const pesoTexto = $('#medida-peso').value.trim();
  const cinturaTexto = $('#medida-cintura').value.trim();
  const nota = $('#medida-nota').value.trim();

  const pesoKg = pesoTexto === '' ? null : parsearNumero(pesoTexto);
  if (pesoTexto !== '' && (pesoKg === null || pesoKg <= 0)) { showToast('El peso no es válido.'); return; }
  const cinturaCm = cinturaTexto === '' ? null : parsearNumero(cinturaTexto);
  if (cinturaTexto !== '' && (cinturaCm === null || cinturaCm <= 0)) { showToast('La cintura no es válida.'); return; }
  if (pesoKg === null && cinturaCm === null) { showToast('Escribe al menos peso o cintura.'); return; }

  const pesoGr = pesoKg === null ? null : Math.round(pesoKg * 1000);

  try {
    if (editandoMedidaId) {
      const idx = (datos.medidas || []).findIndex((m) => m.id === editandoMedidaId);
      if (idx === -1) return;
      datos.medidas[idx] = {
        ...datos.medidas[idx],
        fecha,
        persona: persona === 'ella' ? 'ella' : 'el',
        pesoGr,
        cinturaCm,
        nota,
        actualizadoEn: new Date().toISOString(),
      };
      showToast('Medida actualizada');
    } else {
      datos.medidas = datos.medidas || [];
      datos.medidas.push(crearMedida({ fecha, persona, pesoGr, cinturaCm, nota }));
      showToast('Medida registrada');
    }
  } catch (err) {
    showToast(err.message);
    return;
  }

  guardar(datos);
  $('#medida-form').classList.add('hidden');
  editandoMedidaId = null;
  renderizar();
}

function confirmarEliminarMedida(id) {
  const m = (datos.medidas || []).find((x) => x.id === id);
  if (!m) return;
  $('#confirm-title').textContent = '¿Eliminar el registro?';
  $('#confirm-message').textContent = `Se eliminará el registro de ${m.fecha}.`;
  $('#confirm-dialog').classList.remove('hidden');
  window._confirmCallback = () => {
    datos.medidas = (datos.medidas || []).filter((x) => x.id !== id);
    registrarEliminado('medida', id);
    guardar(datos);
    renderizar();
    showToast('Registro eliminado');
  };
}

function renderizarViaje() {
  const lista = $('#viaje-list');
  const progreso = $('#viaje-progreso');
  if (!lista || !progreso) return;

  const items = [...(datos.viaje || [])].sort((a, b) => (
    Number(a.hecho) - Number(b.hecho) || String(a.creadoEn || '').localeCompare(String(b.creadoEn || ''))
  ));
  const r = resumenViaje(datos.viaje || []);
  progreso.textContent = `${r.hechos} de ${r.total} listos · ${r.porcentaje}%`;

  lista.innerHTML = items.map((v) => `
    <li class="entry-item viaje-item ${v.hecho ? 'completed' : ''}">
      <button type="button" class="entry-item-checkbox ${v.hecho ? 'checked' : ''}"
              data-viaje-check="${v.id}"
              aria-label="${v.hecho ? 'Marcar como pendiente' : 'Marcar como hecho'}">
        ${v.hecho ? '✓' : ''}
      </button>
      <div class="entry-item-details">
        <span class="entry-item-note viaje-texto">${escaparHTML(v.texto)}</span>
      </div>
      <div class="entry-item-actions">
        <button type="button" class="btn-icon" data-viaje-delete="${v.id}" aria-label="Eliminar pendiente del viaje">🗑️</button>
      </div>
    </li>
  `).join('');
}

function manejarNuevoViaje(e) {
  e.preventDefault();
  const input = $('#viaje-input');
  try {
    datos.viaje = datos.viaje || [];
    datos.viaje.push(crearItemViaje({ texto: input.value }));
  } catch (err) {
    showToast(err.message);
    return;
  }
  input.value = '';
  guardar(datos);
  renderizar();
}

function alternarViaje(id) {
  const item = (datos.viaje || []).find((v) => v.id === id);
  if (!item) return;
  item.hecho = !item.hecho;
  item.actualizadoEn = new Date().toISOString();
  guardar(datos);
  renderizar();
}

function confirmarEliminarViaje(id) {
  const item = (datos.viaje || []).find((v) => v.id === id);
  if (!item) return;
  $('#confirm-title').textContent = '¿Eliminar del checklist?';
  $('#confirm-message').textContent = `Se eliminará «${item.texto}».`;
  $('#confirm-dialog').classList.remove('hidden');
  window._confirmCallback = () => {
    datos.viaje = (datos.viaje || []).filter((v) => v.id !== id);
    registrarEliminado('viaje', id);
    guardar(datos);
    renderizar();
    showToast('Elemento eliminado');
  };
}

// ---------------------------------------------------------------------------
// Reglas recurrentes (administrar)
// ---------------------------------------------------------------------------

function renderizarListaReglas() {
  const cont = $('#recurrentes-list');
  if (!cont) return;
  const moneda = datos.configuracion.moneda;
  const reglas = datos.reglasRecurrentes || [];

  if (reglas.length === 0) {
    cont.innerHTML = '<p class="empty-state">No hay reglas recurrentes. Activa «Frecuencia» al crear un ingreso o egreso.</p>';
    return;
  }

  cont.innerHTML = reglas.map((r) => {
    const esEgreso = r.tipo === 'egreso';
    const cats = esEgreso ? datos.categoriasEgresos : datos.categoriasIngresos;
    const cat = cats.find((c) => c.id === r.categoriaId);
    const frecuencia = r.frecuencia === 'semanal' ? 'Semanal' : r.frecuencia === 'quincenal' ? 'Quincenal' : 'Mensual';
    const detalle = [
      cat ? cat.nombre : 'Sin categoría',
      frecuencia,
      etiquetaPersona(r.persona),
      r.nota || '',
    ].filter(Boolean).join(' · ');

    return `
      <div class="regla-item ${r.activa ? '' : 'pausada'}">
        <div class="regla-info">
          <strong class="${esEgreso ? 'regla-egreso' : 'regla-ingreso'}">${esEgreso ? '−' : '+'}${formatearMonto(r.monto, moneda)}</strong>
          <span>${escaparHTML(detalle)}</span>
          <span class="regla-estado">${r.activa ? 'Activa' : 'Pausada'}</span>
        </div>
        <div class="regla-actions">
          <button type="button" class="btn btn-secondary btn-sm" data-regla-edit="${escaparHTML(r.id)}">Editar</button>
          <button type="button" class="btn btn-secondary btn-sm" data-regla-toggle="${escaparHTML(r.id)}">${r.activa ? 'Pausar' : 'Activar'}</button>
          <button type="button" class="btn btn-link" data-regla-delete="${escaparHTML(r.id)}">Eliminar</button>
        </div>
      </div>
    `;
  }).join('');
}

function cerrarFormRegla() {
  const form = $('#regla-form');
  if (form) form.classList.add('hidden');
  const id = $('#regla-id');
  if (id) id.value = '';
  ['#regla-monto-error', '#regla-error'].forEach((sel) => {
    const el = $(sel);
    if (el) el.textContent = '';
  });
}

function abrirFormRegla(id) {
  const regla = (datos.reglasRecurrentes || []).find((r) => r.id === id);
  if (!regla) return;
  const esEgreso = regla.tipo === 'egreso';
  const cats = esEgreso ? datos.categoriasEgresos : datos.categoriasIngresos;
  const select = $('#regla-categoria');
  select.innerHTML = cats.map((c) =>
    `<option value="${escaparHTML(c.id)}">${escaparHTML(c.nombre)}</option>`
  ).join('');

  $('#regla-id').value = regla.id;
  $('#regla-form-tipo').textContent = esEgreso ? 'Egreso recurrente' : 'Ingreso recurrente';
  $('#regla-monto').value = (regla.monto / 100).toString();
  $('#regla-frecuencia').value = regla.frecuencia;
  select.value = cats.some((c) => c.id === regla.categoriaId) ? regla.categoriaId : (cats[0]?.id || '');
  $('#regla-persona').value = normalizarPersona(regla.persona);
  $('#regla-nota').value = regla.nota || '';
  $('#regla-monto-error').textContent = '';
  $('#regla-error').textContent = '';
  $('#regla-form').classList.remove('hidden');
  if ($('#regla-form').scrollIntoView) $('#regla-form').scrollIntoView({ block: 'nearest' });
  $('#regla-monto').focus();
  $('#regla-monto').select();
}

function manejarFormRegla(e) {
  e.preventDefault();
  const id = $('#regla-id').value;
  const idx = (datos.reglasRecurrentes || []).findIndex((r) => r.id === id);
  const montoError = $('#regla-monto-error');
  const errorEl = $('#regla-error');
  if (montoError) montoError.textContent = '';
  if (errorEl) errorEl.textContent = '';
  if (idx === -1) { cerrarFormRegla(); return; }

  const monto = aCentavos($('#regla-monto').value);
  if (!monto) {
    if (montoError) montoError.textContent = 'Ingresa un monto válido mayor a 0.';
    $('#regla-monto').focus();
    return;
  }

  try {
    datos.reglasRecurrentes[idx] = actualizarReglaRecurrente(datos.reglasRecurrentes[idx], {
      monto,
      categoriaId: $('#regla-categoria').value,
      frecuencia: $('#regla-frecuencia').value,
      persona: $('#regla-persona').value,
      nota: $('#regla-nota').value.trim(),
    });
  } catch (err) {
    if (errorEl) errorEl.textContent = err.message;
    showToast(err.message);
    return;
  }

  guardar(datos);
  cerrarFormRegla();
  renderizarListaReglas();
  renderizar();
  showToast('Regla actualizada: los próximos movimientos usarán los nuevos datos');
}

function abrirDialogRecurrentes() {
  cerrarFormRegla();
  renderizarListaReglas();
  $('#recurrentes-dialog').classList.remove('hidden');
}

function cerrarDialogRecurrentes() {
  cerrarFormRegla();
  $('#recurrentes-dialog').classList.add('hidden');
}

function alternarRegla(id) {
  const regla = (datos.reglasRecurrentes || []).find((r) => r.id === id);
  if (!regla) return;
  regla.activa = !regla.activa;
  regla.actualizadoEn = new Date().toISOString();
  guardar(datos);
  renderizarListaReglas();
  renderizar();
  showToast(regla.activa ? 'Regla activada' : 'Regla pausada');
}

function confirmarEliminarRegla(id) {
  const regla = (datos.reglasRecurrentes || []).find((r) => r.id === id);
  if (!regla) return;

  $('#confirm-title').textContent = '¿Eliminar la regla recurrente?';
  $('#confirm-message').textContent = 'Los movimientos ya registrados se conservan; la regla dejará de generar nuevos.';
  $('#confirm-dialog').classList.remove('hidden');
  window._confirmCallback = () => {
    datos.reglasRecurrentes = (datos.reglasRecurrentes || []).filter((r) => r.id !== id);
    registrarEliminado('regla', id);
    if ($('#regla-id').value === id) cerrarFormRegla();
    guardar(datos);
    renderizarListaReglas();
    renderizar();
    showToast('Regla eliminada');
  };
}

// ============================================================================
// Eventos
// ============================================================================

function conectarEventos() {
  // Navegación por tabs
  $$('.nav-tab').forEach((tab) => {
    tab.addEventListener('click', () => cambiarVista(tab.dataset.view));
  });

  // Botones "Ver todos" con data-goto
  $$('[data-goto]').forEach((btn) => {
    btn.addEventListener('click', () => cambiarVista(btn.dataset.goto));
  });

  // Navegación de mes — Dashboard
  $('#mes-anterior').addEventListener('click', () => {
    mesActual = mesAnterior(mesActual);
    renderizar();
  });
  $('#mes-siguiente').addEventListener('click', () => {
    mesActual = mesSiguiente(mesActual);
    const hoy = mesDe(hoyLocal());
    if (compararFechas(mesActual, hoy) <= 0) {
      mesActual = mesActual === hoy ? hoy : mesSiguiente(mesActual);
      if (compararFechas(mesActual, hoy) > 0) mesActual = hoy;
      renderizar();
    } else {
      renderizar();
    }
  });

  // Navegación de mes — Ingresos
  $('#ingresos-mes-anterior').addEventListener('click', () => {
    mesIngresos = mesAnterior(mesIngresos);
    renderizar();
  });
  $('#ingresos-mes-siguiente').addEventListener('click', () => {
    mesIngresos = mesSiguiente(mesIngresos);
    renderizar();
  });

  // Navegación de mes — Egresos
  $('#egresos-mes-anterior').addEventListener('click', () => {
    mesEgresos = mesAnterior(mesEgresos);
    renderizar();
  });
  $('#egresos-mes-siguiente').addEventListener('click', () => {
    mesEgresos = mesSiguiente(mesEgresos);
    renderizar();
  });

  // Filtros de categoría
  $('#ingresos-filtro-categoria').addEventListener('change', (e) => {
    filtroCategoriaIngresos = e.target.value;
    renderizar();
  });
  $('#egresos-filtro-categoria').addEventListener('change', (e) => {
    filtroCategoriaEgresos = e.target.value;
    renderizar();
  });

  // Filtro de estado pendientes
  $('#pendientes-filtro-estado').addEventListener('change', (e) => {
    filtroEstadoPendientes = e.target.value;
    renderizar();
  });

  // Botones agregar
  $('#add-ingreso-btn').addEventListener('click', () => abrirFormIngreso());
  $('#add-egreso-btn').addEventListener('click', () => abrirFormEgreso());
  $('#add-pendiente-btn').addEventListener('click', () => abrirFormPendiente());

  // Captura rápida
  $('#quick-add').addEventListener('click', () => abrirQuick('egreso'));
  $('#quick-close').addEventListener('click', cerrarQuick);
  $('#quick-sheet').addEventListener('click', (e) => {
    if (e.target.id === 'quick-sheet') cerrarQuick();
  });
  $('#quick-form').addEventListener('submit', manejarQuick);
  $('#quick-repeat').addEventListener('click', repetirUltimo);
  $$('#quick-sheet [data-quick-tipo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      quickTipo = btn.dataset.quickTipo;
      quickCategoriaId = null;
      actualizarQuick();
    });
  });
  $('#quick-chips').addEventListener('click', (e) => {
    const chip = e.target.closest('[data-quick-cat]');
    if (!chip) return;
    quickCategoriaId = chip.dataset.quickCat;
    actualizarQuick();
  });

  // ¿Quién? en la captura rápida
  $$('#quick-sheet [data-quick-persona]').forEach((btn) => {
    btn.addEventListener('click', () => {
      quickPersona = btn.dataset.quickPersona;
      actualizarQuick();
    });
  });

  // Botones agregar desde estado vacío
  $('#ingresos-empty-add').addEventListener('click', () => abrirFormIngreso());
  $('#egresos-empty-add').addEventListener('click', () => abrirFormEgreso());
  $('#pendientes-empty-add').addEventListener('click', () => abrirFormPendiente());
  $('#add-fondo-btn').addEventListener('click', () => abrirFormFondo());
  $('#fondos-empty-add').addEventListener('click', () => abrirFormFondo());

  // Formularios
  $('#ingreso-form').addEventListener('submit', (e) => manejarFormIngreso(e));
  $('#egreso-form').addEventListener('submit', (e) => manejarFormEgreso(e));
  $('#pendiente-form').addEventListener('submit', (e) => manejarFormPendiente(e));
  $('#fondo-form').addEventListener('submit', (e) => manejarFormFondo(e));

  // Fondos: abonar / retirar e historial
  $('#fondo-mov-form').addEventListener('submit', manejarFormFondoMov);
  $('#fondo-mov-monto').addEventListener('input', actualizarPreviewFondoMov);
  $('#fondo-mov-cancel').addEventListener('click', cerrarDialogFondoMov);
  $('#fondo-mov-dialog').addEventListener('click', (e) => {
    if (e.target.id === 'fondo-mov-dialog') cerrarDialogFondoMov();
  });
  $('#fondo-hist-close').addEventListener('click', cerrarDialogHistorialFondo);
  $('#fondo-hist-dialog').addEventListener('click', (e) => {
    if (e.target.id === 'fondo-hist-dialog') cerrarDialogHistorialFondo();
  });

  $('#add-medida-btn').addEventListener('click', () => abrirFormMedida());
  $('#medida-form').addEventListener('submit', manejarFormMedida);
  $('#viaje-form').addEventListener('submit', manejarNuevoViaje);

  // Vuelos: referencia y cotizaciones
  $('#add-vuelo-btn').addEventListener('click', abrirDialogCotizacionVuelo);
  $('#vuelo-cot-cancel').addEventListener('click', cerrarDialogCotizacionVuelo);
  $('#vuelo-cot-dialog').addEventListener('click', (e) => {
    if (e.target.id === 'vuelo-cot-dialog') cerrarDialogCotizacionVuelo();
  });
  $('#vuelo-cot-form').addEventListener('submit', manejarFormCotizacionVuelo);
  $('#vuelo-ambito').addEventListener('change', actualizarComparacionVuelo);
  $('#vuelo-monto').addEventListener('input', actualizarComparacionVuelo);
  $('#vuelo-imagen').addEventListener('change', manejarSeleccionImagenVuelo);
  $('#vuelo-imagen-quitar').addEventListener('click', () => {
    imagenVueloActual = null;
    $('#vuelo-imagen').value = '';
    actualizarPreviewImagenVuelo();
  });
  $('#vuelo-img-close').addEventListener('click', cerrarImagenVuelo);
  $('#vuelo-img-dialog').addEventListener('click', (e) => {
    if (e.target.id === 'vuelo-img-dialog') cerrarImagenVuelo();
  });

  // Movimientos recurrentes: administrar
  $('#recurrentes-manage-btn').addEventListener('click', abrirDialogRecurrentes);
  $('#recurrentes-close').addEventListener('click', cerrarDialogRecurrentes);
  $('#recurrentes-dialog').addEventListener('click', (e) => {
    if (e.target.id === 'recurrentes-dialog') cerrarDialogRecurrentes();
  });
  $('#recurrentes-list').addEventListener('click', (e) => {
    const editar = e.target.closest('[data-regla-edit]');
    if (editar) {
      abrirFormRegla(editar.dataset.reglaEdit);
      return;
    }
    const toggle = e.target.closest('[data-regla-toggle]');
    if (toggle) {
      alternarRegla(toggle.dataset.reglaToggle);
      return;
    }
    const eliminar = e.target.closest('[data-regla-delete]');
    if (eliminar) confirmarEliminarRegla(eliminar.dataset.reglaDelete);
  });

  // Reglas recurrentes: formulario de edición
  $('#regla-form').addEventListener('submit', manejarFormRegla);
  $('#regla-cancel').addEventListener('click', cerrarFormRegla);

  // Botones cancelar en formularios
  $$('[data-cancel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      btn.closest('.entry-form').classList.add('hidden');
    });
  });

  // Menús de opciones (delegación de eventos)
  document.addEventListener('click', (e) => {
    // Menú ingreso
    const ingresoMenu = e.target.closest('[data-ingreso-menu]');
    if (ingresoMenu) {
      mostrarOpcionesMenu(e, ingresoMenu.dataset.ingresoMenu, 'ingreso');
      return;
    }

    // Menú egreso
    const egresoMenu = e.target.closest('[data-egreso-menu]');
    if (egresoMenu) {
      mostrarOpcionesMenu(e, egresoMenu.dataset.egresoMenu, 'egreso');
      return;
    }

    // Menú pendiente
    const pendienteMenu = e.target.closest('[data-pendiente-menu]');
    if (pendienteMenu) {
      mostrarOpcionesMenuPendiente(e, pendienteMenu.dataset.pendienteMenu);
      return;
    }

    // Checkbox pendiente
    const pendienteCheck = e.target.closest('[data-pendiente-check]');
    if (pendienteCheck) {
      togglePendiente(pendienteCheck.dataset.pendienteCheck);
      return;
    }

    // Editar presupuesto desde dashboard
    const budgetEdit = e.target.closest('[data-cat-id]');
    if (budgetEdit) {
      abrirDialogPresupuesto(budgetEdit.dataset.catId);
      return;
    }

    // Fondos: abonar / retirar / historial / editar / eliminar
    const fondoAbonar = e.target.closest('[data-fondo-abonar]');
    if (fondoAbonar) {
      abrirDialogFondoMov(fondoAbonar.dataset.fondoAbonar, 'abono');
      return;
    }
    const fondoRetirar = e.target.closest('[data-fondo-retirar]');
    if (fondoRetirar) {
      abrirDialogFondoMov(fondoRetirar.dataset.fondoRetirar, 'retiro');
      return;
    }
    const fondoHist = e.target.closest('[data-fondo-hist]');
    if (fondoHist) {
      abrirDialogHistorialFondo(fondoHist.dataset.fondoHist);
      return;
    }
    const fondoMovDelete = e.target.closest('[data-fondo-mov-delete]');
    if (fondoMovDelete) {
      confirmarEliminarMovimientoFondo(fondoMovDelete.dataset.fondoMovDelete);
      return;
    }
    const fondoMovUsar = e.target.closest('[data-fondo-mov-usar]');
    if (fondoMovUsar) {
      confirmarUsarMovimientoEnConflicto(fondoMovUsar.dataset.fondoMovUsar);
      return;
    }
    const fondoEdit = e.target.closest('[data-fondo-edit]');
    if (fondoEdit) {
      abrirFormFondo(fondoEdit.dataset.fondoEdit);
      return;
    }
    const fondoDelete = e.target.closest('[data-fondo-delete]');
    if (fondoDelete) {
      confirmarEliminarFondo(fondoDelete.dataset.fondoDelete);
      return;
    }

    // Botones "Ver ..." dinámicos (dashboard y plan)
    const goto = e.target.closest('[data-goto]');
    if (goto) {
      cambiarVista(goto.dataset.goto);
      return;
    }

    // Salud: editar / eliminar medida
    const medidaEdit = e.target.closest('[data-medida-edit]');
    if (medidaEdit) {
      abrirFormMedida(medidaEdit.dataset.medidaEdit);
      return;
    }
    const medidaDelete = e.target.closest('[data-medida-delete]');
    if (medidaDelete) {
      confirmarEliminarMedida(medidaDelete.dataset.medidaDelete);
      return;
    }

    // Viaje: marcar / eliminar
    const viajeCheck = e.target.closest('[data-viaje-check]');
    if (viajeCheck) {
      alternarViaje(viajeCheck.dataset.viajeCheck);
      return;
    }
    const viajeDelete = e.target.closest('[data-viaje-delete]');
    if (viajeDelete) {
      confirmarEliminarViaje(viajeDelete.dataset.viajeDelete);
      return;
    }

    // Vuelos: ver captura de referencia / cotización y eliminar cotización
    const vueloRef = e.target.closest('[data-vuelo-ref]');
    if (vueloRef) {
      const item = VUELOS_REFERENCIA.items.find((v) => v.id === vueloRef.dataset.vueloRef);
      if (item) {
        abrirImagenVuelo(item.imagenArchivo, `${item.titulo} · ${formatearMonto(item.monto, datos.configuracion.moneda)} (2 pax)`);
      }
      return;
    }
    const vueloCotImg = e.target.closest('[data-vuelo-cot-img]');
    if (vueloCotImg) {
      const cot = (datos.cotizacionesVuelo || []).find((c) => c.id === vueloCotImg.dataset.vueloCotImg);
      if (cot && cot.imagen) {
        const ambito = AMBITOS_VUELO.find((a) => a.id === cot.ambito) || AMBITOS_VUELO[0];
        abrirImagenVuelo(cot.imagen, `${ambito.nombre} · ${formatearMonto(cot.monto, datos.configuracion.moneda)} · ${formatearFecha(cot.fecha)}`);
      }
      return;
    }
    const vueloCotDelete = e.target.closest('[data-vuelo-cot-delete]');
    if (vueloCotDelete) {
      confirmarEliminarCotizacionVuelo(vueloCotDelete.dataset.vueloCotDelete);
      return;
    }

    // Cerrar menús al hacer clic fuera
    if (!e.target.closest('.options-menu') && !e.target.closest('.settings-menu')) {
      cerrarOpcionesMenu();
      cerrarSettingsMenu();
    }
  });

  // Acciones del menú de opciones
  $$('.options-menu-item').forEach((item) => {
    item.addEventListener('click', () => {
      const action = item.dataset.action;
      if (!opcionesMenuTarget) return;

      if (action === 'edit') {
        if (opcionesMenuTarget.tipo === 'ingreso') abrirFormIngreso(opcionesMenuTarget.id);
        else if (opcionesMenuTarget.tipo === 'egreso') abrirFormEgreso(opcionesMenuTarget.id);
      } else if (action === 'delete') {
        if (opcionesMenuTarget.tipo === 'ingreso') confirmarEliminar('ingreso', opcionesMenuTarget.id);
        else if (opcionesMenuTarget.tipo === 'egreso') confirmarEliminar('egreso', opcionesMenuTarget.id);
      } else if (action === 'budget') {
        // No aplica para ingresos/egresos individuales
      }

      cerrarOpcionesMenu();
    });
  });

  // Diálogo de confirmación
  $('#confirm-yes').addEventListener('click', () => {
    if (window._confirmCallback) {
      const callback = window._confirmCallback;
      window._confirmCallback = null;
      callback();
    }
    cerrarDialogConfirmacion();
  });
  $('#confirm-no').addEventListener('click', () => {
    window._confirmCallback = null;
    cerrarDialogConfirmacion();
  });

  // Presupuesto
  $('#presupuesto-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const montoTexto = $('#presupuesto-monto').value;
    const centavos = aCentavos(montoTexto);

    if (centavos === null && montoTexto.trim() !== '') {
      showToast('Monto no válido');
      return;
    }

    const catId = window._presupuestoCatId;
    if (!catId) return;

    if (centavos === null || centavos === 0) {
      delete datos.presupuestos[catId];
    } else {
      datos.presupuestos[catId] = centavos;
    }
    datos.presupuestosActualizadoEn = new Date().toISOString();

    guardar(datos);
    cerrarDialogPresupuesto();
    renderizar();
  });

  // Botón de configuración
  $('#settings-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    const menu = $('#settings-menu');
    menu.classList.toggle('hidden');
    if (!menu.classList.contains('hidden')) {
      actualizarEstadoRespaldo();
      actualizarEstadoAlmacenamiento();
    }
  });

  // Acciones del menú de configuración
  $$('.settings-menu-item').forEach((item) => {
    item.addEventListener('click', () => {
      const action = item.dataset.action;
      cerrarSettingsMenu();

      if (action === 'cuenta') abrirDialogCuenta();
      else if (action === 'moneda') cambiarMoneda();
      else if (action === 'tema') cambiarTema();
      else if (action === 'exportar') exportarDatos();
      else if (action === 'exportar-csv') exportarCSV();
      else if (action === 'importar') $('#import-file').click();
      else if (action === 'probar-respaldo') $('#verify-file').click();
    });
  });

  // Diálogo de exportación
  $('#export-share').addEventListener('click', compartirRespaldo);
  $('#export-download').addEventListener('click', descargarRespaldoPendiente);
  $('#export-cancel').addEventListener('click', cerrarDialogoExportar);

  // Probar un respaldo
  $('#verify-file').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) verificarArchivo(file);
    e.target.value = '';
  });
  $('#verify-close').addEventListener('click', cerrarDialogoVerificacion);

  // Salir del modo ejemplo
  $('#demo-start').addEventListener('click', empezarDatosReales);

  // Cuenta y nube
  $('#cuenta-form').addEventListener('submit', manejarLoginNube);
  $('#cuenta-cancel').addEventListener('click', cerrarDialogCuenta);
  $('#cuenta-cerrar').addEventListener('click', cerrarDialogCuenta);
  $('#cuenta-cerrar2').addEventListener('click', cerrarDialogCuenta);
  $('#cuenta-sync').addEventListener('click', () => sincronizarNube({ avisar: true }));
  $('#cuenta-logout').addEventListener('click', cerrarSesionNubeApp);
  $('#cuenta-adoptar').addEventListener('click', adoptarNubePendiente);
  $('#cuenta-decision-cancel').addEventListener('click', () => {
    cerrarDialogCuenta();
    showToast('Seguirás en modo local. Puedes usar los datos de la nube cuando quieras desde Cuenta y sincronización.');
  });
  $('#cuenta-decision-logout').addEventListener('click', cerrarSesionNubeApp);
  $('#cuenta-dialog').addEventListener('click', (e) => {
    if (e.target.id === 'cuenta-dialog') cerrarDialogCuenta();
  });

  // Recuperar contraseña (solicitud y enlace de correo)
  $('#cuenta-olvide').addEventListener('click', () => mostrarRecuperacionCuenta());
  $('#recuperar-volver').addEventListener('click', volverALoginCuenta);
  $('#recuperar-form').addEventListener('submit', manejarRecuperacionNube);
  $('#reset-form').addEventListener('submit', manejarResetPassword);
  $('#reset-cerrar').addEventListener('click', cerrarDialogoReset);

  // Importar archivo: el manejador se conecta una sola vez en init()
  // para que funcione también durante la recuperación.

  // Recordatorio de respaldo
  $('#backup-now')?.addEventListener('click', exportarDatos);
  $('#backup-later')?.addEventListener('click', () => {
    const hasta = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
    try { localStorage.setItem(RESPALDO_OMITIDO_KEY, hasta); } catch (_) { /* ignorar */ }
    $('#backup-reminder')?.classList.add('hidden');
  });

  // Toast cerrar
  $('.toast-close').addEventListener('click', () => {
    $('#recurrentes-toast').classList.add('hidden');
  });
  $('#toast').addEventListener('click', () => {
    $('#toast').classList.add('hidden');
  });

  // Cerrar menús con Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      cerrarOpcionesMenu();
      cerrarSettingsMenu();
      cerrarDialogConfirmacion();
      cerrarDialogPresupuesto();
      cerrarDialogoExportar();
      cerrarDialogoVerificacion();
      cerrarDialogRecurrentes();
      cerrarDialogCuenta();
      cerrarQuick();
    }
  });
}

// ============================================================================
// Captura rápida (monto → categoría → guardar)
// ============================================================================

function abrirQuick(tipo = 'egreso') {
  quickTipo = tipo;
  quickCategoriaId = null;
  quickPersona = 'comun';

  $('#quick-monto').value = '';
  $('#quick-nota').value = '';
  $('#quick-sheet').classList.remove('hidden');
  actualizarQuick();
  $('#quick-monto').focus();
}

function cerrarQuick() {
  $('#quick-sheet').classList.add('hidden');
}

function actualizarQuick() {
  $$('#quick-sheet [data-quick-tipo]').forEach((btn) => {
    const activo = btn.dataset.quickTipo === quickTipo;
    btn.classList.toggle('active', activo);
    btn.setAttribute('aria-pressed', activo ? 'true' : 'false');
  });

  $$('#quick-sheet [data-quick-persona]').forEach((btn) => {
    const activo = btn.dataset.quickPersona === quickPersona;
    btn.classList.toggle('active', activo);
    btn.setAttribute('aria-pressed', activo ? 'true' : 'false');
  });

  const categorias = quickTipo === 'ingreso' ? datos.categoriasIngresos : datos.categoriasEgresos;
  const movimientos = quickTipo === 'ingreso' ? datos.ingresos : datos.egresos;
  const frecuentes = categoriasFrecuentes(movimientos, categorias, 4);

  if (!quickCategoriaId || !categorias.some((c) => c.id === quickCategoriaId)) {
    quickCategoriaId = frecuentes[0]?.id || categorias[0]?.id || null;
  }

  $('#quick-chips').innerHTML = frecuentes.map((c) => `
    <button type="button" class="chip ${c.id === quickCategoriaId ? 'active' : ''}"
            data-quick-cat="${escaparHTML(c.id)}" aria-pressed="${c.id === quickCategoriaId}">
      ${escaparHTML(c.nombre)}
    </button>
  `).join('');

  const btnRepetir = $('#quick-repeat');
  const reciente = movimientoReciente(movimientos);
  if (reciente) {
    const cat = categorias.find((c) => c.id === reciente.categoriaId);
    btnRepetir.textContent = `Repetir: ${cat ? cat.nombre : 'Otros'} ${formatearMonto(reciente.monto, datos.configuracion.moneda)}`;
    btnRepetir.dataset.repetirId = reciente.id;
    btnRepetir.classList.remove('hidden');
  } else {
    btnRepetir.dataset.repetirId = '';
    btnRepetir.classList.add('hidden');
  }
}

function repetirUltimo() {
  const lista = quickTipo === 'ingreso' ? datos.ingresos : datos.egresos;
  const id = $('#quick-repeat').dataset.repetirId;
  const movimiento = lista.find((m) => m.id === id) || movimientoReciente(lista);
  if (!movimiento) return;

  $('#quick-monto').value = (movimiento.monto / 100).toString();
  $('#quick-nota').value = movimiento.nota || '';
  quickCategoriaId = movimiento.categoriaId;
  quickPersona = normalizarPersona(movimiento.persona);
  actualizarQuick();
  $('#quick-monto').focus();
  $('#quick-monto').select();
}

function manejarQuick(e) {
  e.preventDefault();

  const centavos = aCentavos($('#quick-monto').value);
  if (!centavos) {
    showToast('Ingresa un monto válido mayor a 0.');
    $('#quick-monto').focus();
    return;
  }
  if (!quickCategoriaId) {
    showToast('Elige una categoría.');
    return;
  }

  const nota = $('#quick-nota').value.trim();
  const fecha = hoyLocal();

  try {
    if (quickTipo === 'ingreso') {
      datos.ingresos.push(crearIngreso({ monto: centavos, fecha, categoriaId: quickCategoriaId, nota, persona: quickPersona }));
    } else {
      datos.egresos.push(crearEgreso({ monto: centavos, fecha, categoriaId: quickCategoriaId, nota, persona: quickPersona }));
    }
  } catch (err) {
    showToast(err.message);
    return;
  }

  const guardado = guardar(datos);
  cerrarQuick();
  showToast(guardado
    ? (quickTipo === 'ingreso' ? 'Ingreso registrado' : 'Gasto registrado')
    : 'No se pudo guardar. Exporta un respaldo ahora.');
  renderizar();
  mostrarRecordatorioRespaldo();
}

function conectarImportacion() {
  $('#import-file').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (modoDemo) {
      showToast('Sal del ejemplo para importar datos.');
    } else if (modoRecuperacion) {
      importarEnRecuperacion(file);
    } else {
      importarArchivo(file);
    }
    e.target.value = '';
  });
}

// ---------------------------------------------------------------------------
// Vuelos: capturas de referencia y cotizaciones para comparar
// ---------------------------------------------------------------------------

function textoDiferenciaVuelo(diff, pct, moneda, etiqueta) {
  if (diff === null || diff === undefined) return '';
  if (diff === 0) return `Igual ${etiqueta}`;
  const monto = formatearMonto(Math.abs(diff), moneda);
  const porcentaje = (pct === null || pct === undefined)
    ? ''
    : ` (${diff > 0 ? '+' : '−'}${Math.abs(pct)}%)`;
  return diff < 0
    ? `▼ ${monto} menos ${etiqueta}${porcentaje}`
    : `▲ ${monto} más ${etiqueta}${porcentaje}`;
}

function renderizarVuelos() {
  const cont = $('#vuelos-referencia-list');
  if (!cont) return;
  const moneda = datos.configuracion.moneda;

  const nota = $('#vuelos-referencia-nota');
  if (nota) {
    nota.textContent = `Capturas de referencia del ${formatearFecha(VUELOS_REFERENCIA.capturadoEn)} para 2 personas: total ${formatearMonto(VUELOS_REFERENCIA.total, moneda)}. Toca una imagen para verla en grande; sirven para comparar cuando recotices.`;
  }

  cont.innerHTML = VUELOS_REFERENCIA.items.map((it) => `
    <button type="button" class="vuelo-ref-card" data-vuelo-ref="${escaparHTML(it.id)}" aria-label="Ver captura: ${escaparHTML(it.titulo)}">
      <span class="vuelo-ref-thumb"><img src="${escaparHTML(it.imagenArchivo)}" alt="${escaparHTML(it.titulo)}" loading="lazy"></span>
      <span class="vuelo-ref-info">
        <strong>${escaparHTML(it.titulo)}</strong>
        <span class="vuelo-ref-price">${formatearMonto(it.monto, moneda)}</span>
        <span class="vuelo-ref-desc">${escaparHTML(it.descripcion)}</span>
      </span>
    </button>
  `).join('') + `
    <div class="vuelo-ref-total">
      <span>Total de referencia (2 pax)</span>
      <strong>${formatearMonto(VUELOS_REFERENCIA.total, moneda)}</strong>
    </div>`;

  const analizadas = analizarCotizacionesVuelo(datos.cotizacionesVuelo || []);
  const lista = $('#vuelos-cot-list');
  const vacio = $('#vuelos-cot-empty');
  const count = $('#vuelos-cot-count');
  if (!lista || !vacio) return;

  if (analizadas.length === 0) {
    lista.innerHTML = '';
    vacio.textContent = 'Aún no hay cotizaciones nuevas. Cuando revises vuelos, pulsa «+ Nueva cotización», anota el precio y adjunta la captura para compararlo con la referencia.';
    vacio.classList.remove('hidden');
    if (count) count.textContent = '';
    return;
  }

  vacio.classList.add('hidden');
  if (count) count.textContent = `${analizadas.length} ${analizadas.length === 1 ? 'guardada' : 'guardadas'}`;

  lista.innerHTML = [...analizadas].reverse().map((c) => {
    const ambito = AMBITOS_VUELO.find((a) => a.id === c.ambito) || AMBITOS_VUELO[0];
    const textoRef = textoDiferenciaVuelo(c.diffReferencia, c.porcentajeReferencia, moneda, 'que la referencia');
    const textoPrev = c.diffAnterior === null
      ? ''
      : textoDiferenciaVuelo(c.diffAnterior, c.porcentajeAnterior, moneda, 'que la anterior');
    const detalle = [c.aerolinea, c.nota].filter(Boolean).map((t) => escaparHTML(t)).join(' · ');
    return `
      <article class="vuelo-cot-card">
        <div class="vuelo-cot-head">
          <div class="vuelo-cot-main">
            <span class="vuelo-cot-ambito">${escaparHTML(ambito.nombre)}</span>
            <strong class="vuelo-cot-precio">${formatearMonto(c.monto, moneda)}</strong>
            <span class="vuelo-cot-fecha">Cotizado ${formatearFecha(c.fecha)}${c.fechaViaje ? ` · Viaje: ${escaparHTML(c.fechaViaje)}` : ''}</span>
          </div>
          <button type="button" class="btn btn-link btn-sm" data-vuelo-cot-delete="${escaparHTML(c.id)}">Eliminar</button>
        </div>
        <div class="vuelo-cot-badges">
          <span class="vuelo-delta ${c.direccionReferencia}">${escaparHTML(textoRef)}</span>
          ${textoPrev ? `<span class="vuelo-delta prev ${c.direccionAnterior}">${escaparHTML(textoPrev)}</span>` : ''}
        </div>
        ${detalle ? `<p class="vuelo-cot-nota">${detalle}</p>` : ''}
        ${c.imagen ? `<button type="button" class="vuelo-cot-thumb" data-vuelo-cot-img="${escaparHTML(c.id)}" aria-label="Ver captura de la cotización"><img src="${escaparHTML(c.imagen)}" alt="Captura de la cotización del ${escaparHTML(formatearFecha(c.fecha))}" loading="lazy"></button>` : ''}
      </article>`;
  }).join('');
}

function ambitoVueloSeleccionado() {
  return AMBITOS_VUELO.find((a) => a.id === $('#vuelo-ambito').value) || AMBITOS_VUELO[0];
}

function actualizarComparacionVuelo() {
  const el = $('#vuelo-comparacion');
  if (!el) return;
  const ref = ambitoVueloSeleccionado();
  const moneda = datos.configuracion.moneda;
  const monto = aCentavos($('#vuelo-monto').value);
  if (!monto) {
    el.className = 'vuelo-comparacion';
    el.textContent = `Referencia: ${formatearMonto(ref.montoReferencia, moneda)}`;
    return;
  }
  const diff = monto - ref.montoReferencia;
  const pct = ref.montoReferencia > 0 ? Math.round((diff / ref.montoReferencia) * 1000) / 10 : 0;
  const dir = diff < 0 ? 'baja' : diff > 0 ? 'sube' : 'igual';
  el.className = `vuelo-comparacion ${dir}`;
  el.textContent = diff === 0
    ? `Igual que la referencia (${formatearMonto(ref.montoReferencia, moneda)})`
    : `${textoDiferenciaVuelo(diff, pct, moneda, 'que la referencia')} · ref. ${formatearMonto(ref.montoReferencia, moneda)}`;
}

function actualizarPreviewImagenVuelo() {
  const wrap = $('#vuelo-imagen-preview-wrap');
  const img = $('#vuelo-imagen-preview');
  const info = $('#vuelo-imagen-info');
  if (!wrap || !img || !info) return;
  if (imagenVueloActual) {
    img.src = imagenVueloActual;
    wrap.classList.remove('hidden');
    const kb = Math.round((imagenVueloActual.length * 0.75) / 1024);
    info.textContent = `Foto lista (~${kb} KB); se guarda comprimida en tu documento para verla sin conexión.`;
  } else {
    wrap.classList.add('hidden');
    img.removeAttribute('src');
    info.textContent = 'Si adjuntas una captura, se comprime y se guarda en tu documento para verla sin conexión.';
  }
}

function comprimirImagen(file, maxLado = 1200, calidad = 0.72) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('La imagen no es válida.'));
      img.onload = () => {
        const escala = Math.min(1, maxLado / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round((img.width || 1) * escala));
        const h = Math.max(1, Math.round((img.height || 1) * escala));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', calidad));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

async function manejarSeleccionImagenVuelo(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const errorEl = $('#vuelo-cot-error');
  if (errorEl) errorEl.textContent = '';
  try {
    imagenVueloActual = await comprimirImagen(file);
    actualizarPreviewImagenVuelo();
  } catch (err) {
    imagenVueloActual = null;
    e.target.value = '';
    actualizarPreviewImagenVuelo();
    if (errorEl) errorEl.textContent = err.message || 'No se pudo procesar la imagen.';
  }
}

function abrirDialogCotizacionVuelo() {
  const moneda = datos.configuracion.moneda;
  const sel = $('#vuelo-ambito');
  sel.innerHTML = AMBITOS_VUELO.map((a) =>
    `<option value="${escaparHTML(a.id)}">${escaparHTML(a.nombre)} — ref. ${formatearMonto(a.montoReferencia, moneda)}</option>`
  ).join('');
  sel.value = 'total';
  $('#vuelo-monto').value = '';
  $('#vuelo-fecha').value = hoyLocal();
  $('#vuelo-fecha').max = hoyLocal();
  $('#vuelo-fecha-viaje').value = '';
  $('#vuelo-aerolinea').value = '';
  $('#vuelo-nota').value = '';
  $('#vuelo-imagen').value = '';
  $('#vuelo-cot-error').textContent = '';
  imagenVueloActual = null;
  actualizarPreviewImagenVuelo();
  actualizarComparacionVuelo();
  $('#vuelo-cot-dialog').classList.remove('hidden');
  setTimeout(() => $('#vuelo-monto').focus(), 0);
}

function cerrarDialogCotizacionVuelo() {
  $('#vuelo-cot-dialog').classList.add('hidden');
  imagenVueloActual = null;
  const input = $('#vuelo-imagen');
  if (input) input.value = '';
}

function manejarFormCotizacionVuelo(e) {
  e.preventDefault();
  const errorEl = $('#vuelo-cot-error');
  if (errorEl) errorEl.textContent = '';

  const monto = aCentavos($('#vuelo-monto').value);
  if (!monto) {
    if (errorEl) errorEl.textContent = 'Ingresa un precio válido mayor a 0.';
    $('#vuelo-monto').focus();
    return;
  }

  try {
    const cotizacion = crearCotizacionVuelo({
      ambito: $('#vuelo-ambito').value,
      monto,
      fecha: $('#vuelo-fecha').value,
      fechaViaje: $('#vuelo-fecha-viaje').value,
      aerolinea: $('#vuelo-aerolinea').value,
      nota: $('#vuelo-nota').value,
      imagen: imagenVueloActual || '',
    }, { hoy: hoyLocal() });
    datos.cotizacionesVuelo = datos.cotizacionesVuelo || [];
    datos.cotizacionesVuelo.push(cotizacion);
  } catch (err) {
    if (errorEl) errorEl.textContent = err.message;
    return;
  }

  const guardado = guardar(datos);
  cerrarDialogCotizacionVuelo();
  renderizarVuelos();
  showToast(guardado ? 'Cotización guardada' : 'No se pudo guardar. Exporta un respaldo ahora.');
}

function confirmarEliminarCotizacionVuelo(id) {
  const cot = (datos.cotizacionesVuelo || []).find((c) => c.id === id);
  if (!cot) return;
  const moneda = datos.configuracion.moneda;
  $('#confirm-title').textContent = '¿Eliminar la cotización?';
  $('#confirm-message').textContent = `Se eliminará la cotización de ${formatearMonto(cot.monto, moneda)} del ${formatearFecha(cot.fecha)}${cot.imagen ? ' y su captura' : ''}.`;
  $('#confirm-dialog').classList.remove('hidden');
  window._confirmCallback = () => {
    datos.cotizacionesVuelo = (datos.cotizacionesVuelo || []).filter((c) => c.id !== id);
    registrarEliminado('cotizacionVuelo', id);
    guardar(datos);
    renderizarVuelos();
    showToast('Cotización eliminada');
  };
}

function abrirImagenVuelo(src, caption) {
  if (!src) return;
  $('#vuelo-img-grande').src = src;
  $('#vuelo-img-caption').textContent = caption || '';
  $('#vuelo-img-dialog').classList.remove('hidden');
}

function cerrarImagenVuelo() {
  $('#vuelo-img-dialog').classList.add('hidden');
  $('#vuelo-img-grande').removeAttribute('src');
}

// ============================================================================
// Formularios
// ============================================================================

function toastMovimientoDeFondo(tipo) {
  showToast(tipo === 'ingreso'
    ? 'Este ingreso viene de un retiro de fondo. Adminístralo desde Fondos → Historial.'
    : 'Este egreso viene de un abono al fondo. Adminístralo desde Fondos → Historial.');
}

function abrirFormIngreso(editId = null) {
  const form = $('#ingreso-form');
  const hoy = hoyLocal();

  if (editId) {
    const ing = datos.ingresos.find((i) => i.id === editId);
    if (!ing) return;
    if (ing.fondoMovimientoId) {
      toastMovimientoDeFondo('ingreso');
      return;
    }
    editandoIngresoId = editId;
    $('#ingreso-id').value = ing.id;
    $('#ingreso-monto').value = (ing.monto / 100).toString();
    $('#ingreso-fecha').value = ing.fecha;
    $('#ingreso-categoria').value = ing.categoriaId;
    $('#ingreso-persona').value = normalizarPersona(ing.persona);
    $('#ingreso-nota').value = ing.nota || '';
    $('#ingreso-frecuencia').value = 'unico'; // No se edita frecuencia
  } else {
    editandoIngresoId = null;
    $('#ingreso-id').value = '';
    $('#ingreso-monto').value = '';
    $('#ingreso-fecha').value = hoy;
    $('#ingreso-categoria').value = datos.categoriasIngresos[0]?.id || '';
    $('#ingreso-persona').value = 'comun';
    $('#ingreso-nota').value = '';
    $('#ingreso-frecuencia').value = 'unico';
  }

  // Limpiar errores
  form.querySelectorAll('.form-error').forEach((el) => el.textContent = '');
  form.querySelectorAll('input').forEach((el) => el.classList.remove('invalid'));

  form.classList.remove('hidden');
  $('#ingreso-monto').focus();
}

function manejarFormIngreso(e) {
  e.preventDefault();
  const moneda = datos.configuracion.moneda;
  const hoy = hoyLocal();

  // Validar monto
  const montoTexto = $('#ingreso-monto').value;
  const centavos = aCentavos(montoTexto);
  const montoError = $('#ingreso-monto-error');
  const montoInput = $('#ingreso-monto');

  if (!centavos) {
    montoError.textContent = 'Ingresa un monto válido mayor a 0.';
    montoInput.classList.add('invalid');
    return;
  }
  montoError.textContent = '';
  montoInput.classList.remove('invalid');

  // Validar fecha
  const fecha = $('#ingreso-fecha').value;
  const fechaError = $('#ingreso-fecha-error');
  const fechaInput = $('#ingreso-fecha');

  if (!fecha) {
    fechaError.textContent = 'La fecha es obligatoria.';
    fechaInput.classList.add('invalid');
    return;
  }
  if (fecha > hoy) {
    fechaError.textContent = 'La fecha no puede estar en el futuro.';
    fechaInput.classList.add('invalid');
    return;
  }
  fechaError.textContent = '';
  fechaInput.classList.remove('invalid');

  // Validar categoría
  const categoriaId = $('#ingreso-categoria').value;
  if (!categoriaId) {
    $('#ingreso-categoria-error').textContent = 'Selecciona una categoría.';
    return;
  }

  const nota = $('#ingreso-nota').value.trim();
  const frecuencia = $('#ingreso-frecuencia').value;
  const persona = $('#ingreso-persona').value;

  if (editandoIngresoId) {
    // Editar
    const idx = datos.ingresos.findIndex((i) => i.id === editandoIngresoId);
    if (idx === -1) return;
    const ahora = new Date();
    datos.ingresos[idx].monto = centavos;
    datos.ingresos[idx].fecha = fecha;
    datos.ingresos[idx].categoriaId = categoriaId;
    datos.ingresos[idx].nota = nota;
    datos.ingresos[idx].persona = normalizarPersona(persona);
    datos.ingresos[idx].actualizadoEn = ahora.toISOString();
    guardar(datos);
    showToast('Ingreso actualizado');
  } else {
    // Crear
    const ingreso = crearIngreso({
      monto: centavos,
      fecha,
      categoriaId,
      nota,
      persona,
    });
    datos.ingresos.push(ingreso);

    // Si es recurrente, crear regla
    if (frecuencia !== 'unico') {
      const regla = crearReglaRecurrente({
        monto: centavos,
        categoriaId,
        nota,
        frecuencia,
        fechaInicio: fecha,
        tipo: 'ingreso',
        persona,
      });

      // El primer ingreso ya existe con la fecha de inicio; se vincula a la regla
      // para que el generador no lo duplique.
      ingreso.reglaId = regla.id;
      datos.reglasRecurrentes.push(regla);
    }

    guardar(datos);
    showToast('Ingreso registrado');
  }

  $('#ingreso-form').classList.add('hidden');
  renderizar();
}

function abrirFormEgreso(editId = null) {
  const form = $('#egreso-form');
  const hoy = hoyLocal();

  if (editId) {
    const egr = datos.egresos.find((e) => e.id === editId);
    if (!egr) return;
    if (egr.fondoMovimientoId) {
      toastMovimientoDeFondo('egreso');
      return;
    }
    editandoEgresoId = editId;
    $('#egreso-id').value = egr.id;
    $('#egreso-monto').value = (egr.monto / 100).toString();
    $('#egreso-fecha').value = egr.fecha;
    $('#egreso-categoria').value = egr.categoriaId;
    $('#egreso-persona').value = normalizarPersona(egr.persona);
    $('#egreso-nota').value = egr.nota || '';
    $('#egreso-frecuencia').value = 'unico'; // No se edita frecuencia
  } else {
    editandoEgresoId = null;
    $('#egreso-id').value = '';
    $('#egreso-monto').value = '';
    $('#egreso-fecha').value = hoy;
    $('#egreso-categoria').value = datos.categoriasEgresos[0]?.id || '';
    $('#egreso-persona').value = 'comun';
    $('#egreso-nota').value = '';
    $('#egreso-frecuencia').value = 'unico';
  }

  form.querySelectorAll('.form-error').forEach((el) => el.textContent = '');
  form.querySelectorAll('input').forEach((el) => el.classList.remove('invalid'));

  form.classList.remove('hidden');
  $('#egreso-monto').focus();
}

function manejarFormEgreso(e) {
  e.preventDefault();

  // Validar monto
  const montoTexto = $('#egreso-monto').value;
  const centavos = aCentavos(montoTexto);
  const montoError = $('#egreso-monto-error');
  const montoInput = $('#egreso-monto');

  if (!centavos) {
    montoError.textContent = 'Ingresa un monto válido mayor a 0.';
    montoInput.classList.add('invalid');
    return;
  }
  montoError.textContent = '';
  montoInput.classList.remove('invalid');

  // Validar fecha
  const fecha = $('#egreso-fecha').value;
  const fechaError = $('#egreso-fecha-error');
  const fechaInput = $('#egreso-fecha');
  const hoy = hoyLocal();

  if (!fecha) {
    fechaError.textContent = 'La fecha es obligatoria.';
    fechaInput.classList.add('invalid');
    return;
  }
  if (fecha > hoy) {
    fechaError.textContent = 'La fecha no puede estar en el futuro.';
    fechaInput.classList.add('invalid');
    return;
  }
  fechaError.textContent = '';
  fechaInput.classList.remove('invalid');

  // Validar categoría
  const categoriaId = $('#egreso-categoria').value;
  if (!categoriaId) {
    $('#egreso-categoria-error').textContent = 'Selecciona una categoría.';
    return;
  }

  const nota = $('#egreso-nota').value.trim();
  const frecuencia = $('#egreso-frecuencia').value;
  const persona = $('#egreso-persona').value;

  if (editandoEgresoId) {
    const idx = datos.egresos.findIndex((e) => e.id === editandoEgresoId);
    if (idx === -1) return;
    const ahora = new Date();
    datos.egresos[idx].monto = centavos;
    datos.egresos[idx].fecha = fecha;
    datos.egresos[idx].categoriaId = categoriaId;
    datos.egresos[idx].nota = nota;
    datos.egresos[idx].persona = normalizarPersona(persona);
    datos.egresos[idx].actualizadoEn = ahora.toISOString();
    guardar(datos);
    showToast('Egreso actualizado');
  } else {
    const egreso = crearEgreso({
      monto: centavos,
      fecha,
      categoriaId,
      nota,
      persona,
    });
    datos.egresos.push(egreso);

    // Gasto fijo o recurrente: se crea una regla que lo repite solo.
    if (frecuencia !== 'unico') {
      const regla = crearReglaRecurrente({
        monto: centavos,
        categoriaId,
        nota,
        frecuencia,
        fechaInicio: fecha,
        tipo: 'egreso',
        persona,
      });
      egreso.reglaId = regla.id;
      datos.reglasRecurrentes.push(regla);
    }

    guardar(datos);
    showToast('Egreso registrado');
  }

  $('#egreso-form').classList.add('hidden');
  renderizar();
}

function abrirFormPendiente(editId = null) {
  const form = $('#pendiente-form');

  if (editId) {
    const p = datos.pendientes.find((pe) => pe.id === editId);
    if (!p) return;
    editandoPendienteId = editId;
    $('#pendiente-id').value = p.id;
    $('#pendiente-titulo').value = p.titulo;
    $('#pendiente-fecha').value = p.fechaLimite || '';
    $('#pendiente-nota').value = p.nota || '';
  } else {
    editandoPendienteId = null;
    $('#pendiente-id').value = '';
    $('#pendiente-titulo').value = '';
    $('#pendiente-fecha').value = '';
    $('#pendiente-nota').value = '';
  }

  form.querySelectorAll('.form-error').forEach((el) => el.textContent = '');
  form.querySelectorAll('input').forEach((el) => el.classList.remove('invalid'));

  form.classList.remove('hidden');
  $('#pendiente-titulo').focus();
}

function manejarFormPendiente(e) {
  e.preventDefault();

  const titulo = $('#pendiente-titulo').value.trim();
  const tituloError = $('#pendiente-titulo-error');
  const tituloInput = $('#pendiente-titulo');

  if (!titulo) {
    tituloError.textContent = 'El título es obligatorio.';
    tituloInput.classList.add('invalid');
    return;
  }
  tituloError.textContent = '';
  tituloInput.classList.remove('invalid');

  const fechaLimite = $('#pendiente-fecha').value || '';
  const nota = $('#pendiente-nota').value.trim();

  if (editandoPendienteId) {
    const idx = datos.pendientes.findIndex((p) => p.id === editandoPendienteId);
    if (idx === -1) return;
    const ahora = new Date();
    datos.pendientes[idx].titulo = titulo;
    datos.pendientes[idx].fechaLimite = fechaLimite;
    datos.pendientes[idx].nota = nota;
    datos.pendientes[idx].actualizadoEn = ahora.toISOString();
    guardar(datos);
    showToast('Pendiente actualizado');
  } else {
    const pendiente = crearPendiente({
      titulo,
      fechaLimite,
      nota,
    });
    datos.pendientes.push(pendiente);
    guardar(datos);
    showToast('Pendiente creado');
  }

  $('#pendiente-form').classList.add('hidden');
  renderizar();
}

// ============================================================================
// Eliminar
// ============================================================================

function confirmarEliminar(tipo, id) {
  if (tipo === 'ingreso') {
    const ing = (datos.ingresos || []).find((i) => i.id === id);
    if (ing && ing.fondoMovimientoId) { toastMovimientoDeFondo('ingreso'); return; }
  } else if (tipo === 'egreso') {
    const egr = (datos.egresos || []).find((e) => e.id === id);
    if (egr && egr.fondoMovimientoId) { toastMovimientoDeFondo('egreso'); return; }
  }
  const titulo = tipo === 'ingreso' ? '¿Eliminar ingreso?' : '¿Eliminar egreso?';
  const mensaje = 'Esta acción no se puede deshacer.';

  $('#confirm-title').textContent = titulo;
  $('#confirm-message').textContent = mensaje;
  $('#confirm-dialog').classList.remove('hidden');

  window._confirmCallback = () => {
    if (tipo === 'ingreso') {
      datos.ingresos = datos.ingresos.filter((i) => i.id !== id);
      registrarEliminado('ingreso', id);
    } else if (tipo === 'egreso') {
      datos.egresos = datos.egresos.filter((e) => e.id !== id);
      registrarEliminado('egreso', id);
    }
    guardar(datos);
    showToast(`${tipo === 'ingreso' ? 'Ingreso' : 'Egreso'} eliminado`);
    renderizar();
  };
}

function confirmarEliminarPendiente(id) {
  $('#confirm-title').textContent = '¿Eliminar pendiente?';
  $('#confirm-message').textContent = 'Esta acción no se puede deshacer.';
  $('#confirm-dialog').classList.remove('hidden');

  window._confirmCallback = () => {
    datos.pendientes = datos.pendientes.filter((p) => p.id !== id);
    registrarEliminado('pendiente', id);
    guardar(datos);
    showToast('Pendiente eliminado');
    renderizar();
  };
}

function cerrarDialogConfirmacion() {
  $('#confirm-dialog').classList.add('hidden');
}

// ============================================================================
// Pendientes: toggle
// ============================================================================

function togglePendiente(id) {
  const p = datos.pendientes.find((pe) => pe.id === id);
  if (!p) return;

  const ahora = new Date();
  if (p.estado === 'pendiente') {
    p.estado = 'completada';
  } else {
    p.estado = 'pendiente';
  }
  p.actualizadoEn = ahora.toISOString();
  guardar(datos);
  renderizar();
}

// ============================================================================
// Menú de opciones
// ============================================================================

function mostrarOpcionesMenu(event, id, tipo) {
  cerrarOpcionesMenu();
  opcionesMenuTarget = { id, tipo };

  const menu = $('#options-menu');
  const rect = event.target.getBoundingClientRect();

  // Mostrar/ocultar opciones según tipo
  const budgetItem = menu.querySelector('[data-action="budget"]');
  if (budgetItem) {
    budgetItem.style.display = tipo === 'egreso' ? 'block' : 'none';
  }

  menu.style.top = `${rect.bottom + 4}px`;
  menu.style.right = `${window.innerWidth - rect.right}px`;
  menu.style.left = 'auto';
  menu.classList.remove('hidden');
}

function mostrarOpcionesMenuPendiente(event, id) {
  cerrarOpcionesMenu();
  opcionesMenuTarget = { id, tipo: 'pendiente' };

  const menu = $('#options-menu');

  // Mostrar solo editar y eliminar para pendientes
  const budgetItem = menu.querySelector('[data-action="budget"]');
  if (budgetItem) budgetItem.style.display = 'none';

  const rect = event.target.getBoundingClientRect();
  menu.style.top = `${rect.bottom + 4}px`;
  menu.style.right = `${window.innerWidth - rect.right}px`;
  menu.style.left = 'auto';
  menu.classList.remove('hidden');

  // Conectar acciones para pendientes
  $$('.options-menu-item').forEach((item) => {
    item.onclick = () => {
      const action = item.dataset.action;
      if (action === 'edit') abrirFormPendiente(id);
      else if (action === 'delete') confirmarEliminarPendiente(id);
      cerrarOpcionesMenu();
    };
  });
}

function cerrarOpcionesMenu() {
  $('#options-menu').classList.add('hidden');
  opcionesMenuTarget = null;
}

// ============================================================================
// Presupuesto
// ============================================================================

function abrirDialogPresupuesto(catId) {
  const cat = datos.categoriasEgresos.find((c) => c.id === catId);
  if (!cat) return;

  const moneda = datos.configuracion.moneda;
  window._presupuestoCatId = catId;

  $('#presupuesto-categoria-nombre').textContent = cat.nombre;
  const presupuestoActual = datos.presupuestos[catId];
  $('#presupuesto-monto').value = presupuestoActual ? (presupuestoActual / 100).toString() : '';

  $('#presupuesto-dialog').classList.remove('hidden');
  $('#presupuesto-monto').focus();
}

function cerrarDialogPresupuesto() {
  $('#presupuesto-dialog').classList.add('hidden');
  window._presupuestoCatId = null;
}

// ============================================================================
// Configuración
// ============================================================================

function cerrarSettingsMenu() {
  $('#settings-menu').classList.add('hidden');
}

function cambiarMoneda() {
  const monedaActual = datos.configuracion.moneda;
  const monedas = MONEDAS_DISPONIBLES;
  const opciones = monedas
    .filter((m) => m !== monedaActual)
    .map((m) => `${m} (${m})`)
    .join('\n');

  const nueva = prompt(
    `Moneda actual: ${monedaActual}\n\nCambiar moneda solo afecta la visualización, no convierte tus montos.\n\nSelecciona una moneda:\n${opciones}`,
    monedaActual
  );

  if (nueva && monedas.includes(nueva.trim())) {
    datos.configuracion.moneda = nueva.trim();
    datos.configuracion.actualizadoEn = new Date().toISOString();
    guardar(datos);
    renderizar();
    showToast(`Moneda cambiada a ${nueva.trim()}`);
  }
}

function cambiarTema() {
  const temaActual = datos.configuracion.tema;
  const temas = ['auto', 'claro', 'oscuro'];
  const opciones = temas.map((t) => t.charAt(0).toUpperCase() + t.slice(1)).join('\n');

  const nuevo = prompt(
    `Tema actual: ${temaActual}\n\nSelecciona un tema:\n${opciones}`,
    temaActual
  );

  if (nuevo && temas.includes(nuevo.trim().toLowerCase())) {
    datos.configuracion.tema = nuevo.trim().toLowerCase();
    datos.configuracion.actualizadoEn = new Date().toISOString();
    guardar(datos);
    aplicarTema(datos.configuracion.tema);
    showToast(`Tema cambiado a ${datos.configuracion.tema}`);
  }
}

function aplicarTema(tema) {
  const html = document.documentElement;
  if (tema === 'auto') {
    html.removeAttribute('data-theme');
  } else {
    html.setAttribute('data-theme', tema);
  }
}

// ============================================================================
// Exportar / Importar
// ============================================================================

let exportPendiente = null;

async function exportarDatos() {
  if (!datos) return;
  if (modoDemo) {
    showToast('El ejemplo no se guarda ni se exporta.');
    return;
  }

  const paquete = await empaquetarRespaldo(datos);
  const nombre = `clara-respaldo-${hoyLocal()}.json`;
  const archivo = new File([paquete.json], nombre, { type: 'application/json' });
  exportPendiente = { archivo, nombre, json: paquete.json };

  const puedeCompartir = Boolean(navigator.canShare && navigator.canShare({ files: [archivo] }));
  if (puedeCompartir) {
    mostrarDialogoExportar(paquete);
  } else {
    descargarArchivo(paquete.json, nombre);
    marcarRespaldo();
    showToast('Respaldo descargado');
  }
}

function mostrarDialogoExportar(paquete) {
  const r = paquete.registros;
  $('#export-summary').textContent =
    `${pluralizar(r.ingresos, 'ingreso', 'ingresos')}, ` +
    `${pluralizar(r.egresos, 'egreso', 'egresos')}, ` +
    `${pluralizar(r.pendientes, 'pendiente', 'pendientes')}` +
    `${r.fondos ? ` y ${pluralizar(r.fondos, 'fondo', 'fondos')}` : ''}. ` +
    'La copia lleva una huella para detectar si se daña.';
  $('#export-share').classList.remove('hidden');
  $('#export-dialog').classList.remove('hidden');
  $('#export-share').focus();
}

async function compartirRespaldo() {
  if (!exportPendiente) return;

  try {
    await navigator.share({
      files: [exportPendiente.archivo],
      title: 'Respaldo de Clara',
      text: 'Copia de mis finanzas personales',
    });
    marcarRespaldo();
    cerrarDialogoExportar();
    showToast('Respaldo compartido');
  } catch (e) {
    if (e && e.name === 'AbortError') return;
    showToast('No se pudo compartir. Descarga el archivo.');
  }
}

function descargarRespaldoPendiente() {
  if (!exportPendiente) return;
  descargarArchivo(exportPendiente.json, exportPendiente.nombre);
  marcarRespaldo();
  cerrarDialogoExportar();
  showToast('Respaldo descargado');
}

/**
 * Descarga todos los movimientos como CSV (para Excel / Google Sheets).
 * Se agrega BOM para que Excel respete los acentos.
 */
function exportarCSV() {
  if (!datos) return;
  if (modoDemo) {
    showToast('El ejemplo no se guarda ni se exporta.');
    return;
  }
  const csv = generarCSV(datos);
  descargarArchivo('\uFEFF' + csv, `clara-movimientos-${hoyLocal()}.csv`, 'text/csv;charset=utf-8');
  showToast('CSV descargado');
}

function descargarArchivo(texto, nombre, tipo = 'application/json') {
  const blob = new Blob([texto], { type: tipo });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  URL.revokeObjectURL(url);
}

function marcarRespaldo() {
  try { localStorage.setItem(RESPALDO_KEY, new Date().toISOString()); } catch (_) { /* ignorar */ }
  $('#backup-reminder')?.classList.add('hidden');
  actualizarEstadoRespaldo();
}

function cerrarDialogoExportar() {
  $('#export-dialog').classList.add('hidden');
  exportPendiente = null;
}

function actualizarEstadoRespaldo() {
  const el = $('#backup-status');
  if (!el) return;

  if (modoDemo) {
    el.textContent = 'Modo ejemplo: no hay copia que guardar.';
    return;
  }

  let ultimo = null;
  let verificado = null;
  try {
    ultimo = localStorage.getItem(RESPALDO_KEY);
    verificado = localStorage.getItem(RESPALDO_VERIFICADO_KEY);
  } catch (_) { /* ignorar */ }

  const partes = [];
  if (ultimo) {
    const dias = diasDesde(ultimo);
    partes.push(dias === 0 ? 'Última copia: hoy' : `Última copia: hace ${dias} día${dias === 1 ? '' : 's'}`);
  } else {
    partes.push('Sin copia todavía');
  }
  if (verificado) {
    const dias = diasDesde(verificado);
    partes.push(dias === 0 ? 'verificada hoy' : `verificada hace ${dias} día${dias === 1 ? '' : 's'}`);
  }
  if (datos) {
    const total = contarRegistros(datos).total;
    if (total > 0) partes.push(pluralizar(total, 'registro', 'registros'));
  }
  el.textContent = partes.join(' · ');
}

function pluralizar(cantidad, singular, plural) {
  return `${cantidad} ${cantidad === 1 ? singular : plural}`;
}

function actualizarEstadoAlmacenamiento() {
  const el = $('#storage-status');
  if (!el) return;

  if (modoDemo) {
    el.textContent = 'Modo ejemplo: no ocupa almacenamiento.';
    return;
  }
  if (!datos) {
    el.textContent = '';
    return;
  }

  const uso = usoAlmacenamiento(datos);
  const porcentaje = uso.porcentaje === 0 && uso.bytes > 0 ? '<1' : String(uso.porcentaje);
  el.textContent = `Datos: ${formatearBytes(uso.bytes)} · ${porcentaje}% de 5 MB`;
}

async function verificarArchivo(file) {
  try {
    const texto = await file.text();
    const resultado = await verificarIntegridadRespaldo(texto);

    if (!resultado.valido) {
      mostrarVerificacion('Respaldo no válido', resultado.error || 'El archivo no se pudo leer.');
      return;
    }

    const registros = contarRegistros(resultado.datos);
    const fechas = [...(resultado.datos.ingresos || []), ...(resultado.datos.egresos || [])]
      .map((m) => m.fecha)
      .filter(Boolean)
      .sort();
    const ultima = fechas.length ? fechas[fechas.length - 1] : null;

    let detalle = `${pluralizar(registros.ingresos, 'ingreso', 'ingresos')}, ` +
      `${pluralizar(registros.egresos, 'egreso', 'egresos')} y ` +
      `${pluralizar(registros.pendientes, 'pendiente', 'pendientes')}.`;
    if (ultima) detalle += ` Movimiento más reciente: ${formatearFecha(ultima)}.`;

    if (resultado.verificado) {
      detalle += ' La huella coincide: la copia está completa.';
      try { localStorage.setItem(RESPALDO_VERIFICADO_KEY, new Date().toISOString()); } catch (_) { /* ignorar */ }
      actualizarEstadoRespaldo();
      mostrarVerificacion('Respaldo válido', detalle);
    } else {
      const aviso = resultado.motivo === 'sin-crypto'
        ? 'Este navegador no puede comprobar la huella, pero el archivo se puede importar.'
        : 'Es una copia antigua sin huella; se puede importar.';
      mostrarVerificacion('Respaldo legible', `${detalle} ${aviso}`);
    }
  } catch {
    mostrarVerificacion('Respaldo no válido', 'No se pudo leer el archivo.');
  }
}

function mostrarVerificacion(titulo, mensaje) {
  $('#verify-title').textContent = titulo;
  $('#verify-message').textContent = mensaje;
  $('#verify-dialog').classList.remove('hidden');
  $('#verify-close').focus();
}

function cerrarDialogoVerificacion() {
  $('#verify-dialog').classList.add('hidden');
}

function empezarDatosReales() {
  const moneda = datos?.configuracion?.moneda || 'MXN';
  modoDemo = false;
  $('#demo-banner').classList.add('hidden');
  datos = crearDatosVacios(moneda);
  guardar(datos);
  mostrarRecordatorioRespaldo();
  actualizarEstadoRespaldo();
  cambiarVista('dashboard');
  showToast('Listo. Ahora registra tus movimientos.');
  iniciarNube();
}

function importarArchivo(file) {
  const reader = new FileReader();
  reader.onload = async (e) => {
    const texto = e.target.result;

    try {
      const resultado = await verificarIntegridadRespaldo(texto);

      if (!resultado.valido) {
        showToast(`Error: ${resultado.error}`);
        return;
      }

      const importado = resultado.datos;

      // Preguntar modo de importación
      const modo = prompt(
        'Importar datos:\n1 = Reemplazar todo (se perderán los datos actuales)\n2 = Fusionar con datos actuales',
        '2'
      );

      if (modo === null) return;

      if (modo === '1') {
        // Reemplazar todo
        const titulo = '¿Reemplazar todos los datos?';
        const mensaje = 'Se perderán todos los datos actuales. Se descargará un respaldo antes.';
        $('#confirm-title').textContent = titulo;
        $('#confirm-message').textContent = mensaje;
        $('#confirm-dialog').classList.remove('hidden');

        // Respaldar antes de tocar nada
        const paquete = await empaquetarRespaldo(datos);
        descargarArchivo(paquete.json, `clara-respaldo-${hoyLocal()}.json`);
        marcarRespaldo();
        crearSnapshot(localStorage, datos);

        window._confirmCallback = () => {
          datos = migrar(importado);
          datos.eliminados = [];
          datos.reemplazadoEn = new Date().toISOString();
          guardar(datos);
          renderizar();
          showToast('Datos reemplazados');
          programarSincronizacion();
        };
      } else {
        // Fusionar
        const fusionResultado = fusionarDatos(datos, importado);
        datos = fusionResultado.datos;
        guardar(datos);
        renderizar();
        const r = fusionResultado.resumen;
        showToast(`${r.agregados} agregados, ${r.actualizados} actualizados, ${r.sinCambios} sin cambios`);
      }
    } catch (err) {
      showToast('El archivo no es válido.');
    }
  };
  reader.readAsText(file);
}

// ============================================================================
// Toast y notificaciones
// ============================================================================

function showToast(mensaje, duracion = 3000) {
  const toast = $('#toast');
  $('#toast-text').textContent = mensaje;
  toast.classList.remove('hidden');

  clearTimeout(window._toastTimeout);
  window._toastTimeout = setTimeout(() => {
    toast.classList.add('hidden');
  }, duracion);
}

function mostrarRecurrentesToast(cantidad) {
  const toast = $('#recurrentes-toast');
  $('#recurrentes-toast-text').textContent = `Se registraron ${cantidad} ${cantidad === 1 ? 'movimiento recurrente' : 'movimientos recurrentes'}.`;
  toast.classList.remove('hidden');

  clearTimeout(window._recurrentesTimeout);
  window._recurrentesTimeout = setTimeout(() => {
    toast.classList.add('hidden');
  }, 5000);
}

// ============================================================================
// Service worker y actualizaciones
// ============================================================================

let actualizacionSolicitada = false;

function registrarServiceWorker() {
  if (!('serviceWorker' in navigator)) return;

  // En desarrollo (localhost) el SW se activa solo con ?sw=1 para no servir
  // versiones viejas mientras se edita. En HTTPS se registra siempre.
  const esLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
  const forzar = new URLSearchParams(location.search).has('sw');
  if (esLocal && !forzar) return;

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js')
      .then((registro) => {
        registro.update().catch(() => { /* sin red */ });

        if (registro.waiting && navigator.serviceWorker.controller) {
          mostrarAvisoActualizacion(registro);
        }

        registro.addEventListener('updatefound', () => {
          const nuevo = registro.installing;
          if (!nuevo) return;
          nuevo.addEventListener('statechange', () => {
            if (nuevo.state === 'installed' && navigator.serviceWorker.controller) {
              mostrarAvisoActualizacion(registro);
            }
          });
        });
      })
      .catch(() => { /* navegador sin soporte o contexto inseguro */ });
  });

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!actualizacionSolicitada) return;
    actualizacionSolicitada = false;
    location.reload();
  });
}

function mostrarAvisoActualizacion(registro) {
  const banner = $('#update-banner');
  const boton = $('#update-now');
  if (!banner || !boton) return;

  banner.classList.remove('hidden');
  boton.onclick = () => {
    actualizacionSolicitada = true;
    boton.disabled = true;
    boton.textContent = 'Actualizando…';

    const esperando = registro.waiting;
    if (esperando) esperando.postMessage({ type: 'SKIP_WAITING' });
    else location.reload();
  };
}

// ============================================================================
// Arrancar
// ============================================================================

init();
registrarServiceWorker();
window.addEventListener('hashchange', comprobarEnlaceRecuperacion);
comprobarEnlaceRecuperacion();
