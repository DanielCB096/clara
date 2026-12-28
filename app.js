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
  // Pareja, fondos y CSV
  resumenPorPersona,
  crearFondo,
  calcularFondos,
  generarCSV,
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

// ============================================================================
// Almacenamiento (sección 11 de DECISIONES.md)
// ============================================================================

let datos = null;
let storageError = false;
let modoRecuperacion = null;
let migracionPendiente = false;
let modoDemo = false;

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
  if (resultado.ok) return true;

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
              <span class="budget-item-dot" style="background-color:${r.categoriaColor}"></span>
              ${r.categoriaNombre}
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
          <button class="budget-item-edit" data-cat-id="${r.categoriaId}" aria-label="Editar presupuesto ${r.categoriaNombre}">✏️</button>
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
        <span>${p.titulo}</span>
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
        <span>${p.nota || catNombre} · ${etiquetaPersona(p.persona)}</span>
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
        <span class="budget-item-dot" style="background-color:${c.color}"></span>
        <span class="week-top-name">${c.nombre}</span>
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
    `<option value="${c.id}">${c.nombre}</option>`
  ).join('');

  // Llenar filtro de categorías
  const filtroSelect = $('#ingresos-filtro-categoria');
  const valorActual = filtroSelect.value;
  filtroSelect.innerHTML = '<option value="">Todas las categorías</option>' +
    datos.categoriasIngresos.map((c) =>
      `<option value="${c.id}">${c.nombre}</option>`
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
            <span class="entry-item-category" style="background-color:${catColor}22;color:${catColor}">${catNombre}</span>
            <span class="entry-item-persona persona-${persona}">${etiquetaPersona(persona)}</span>
            ${ing.nota ? `<span class="entry-item-note">${ing.nota}</span>` : ''}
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
    `<option value="${c.id}">${c.nombre}</option>`
  ).join('');

  // Llenar filtro de categorías
  const filtroSelect = $('#egresos-filtro-categoria');
  const valorActual = filtroSelect.value;
  filtroSelect.innerHTML = '<option value="">Todas las categorías</option>' +
    datos.categoriasEgresos.map((c) =>
      `<option value="${c.id}">${c.nombre}</option>`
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
            <span class="entry-item-category" style="background-color:${catColor}22;color:${catColor}">${catNombre}</span>
            <span class="entry-item-persona persona-${persona}">${etiquetaPersona(persona)}</span>
            ${egr.nota ? `<span class="entry-item-note">${egr.nota}</span>` : ''}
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
            <span class="entry-item-note" style="font-size:var(--font-size-base);color:var(--color-text)">${p.titulo}</span>
            <span class="entry-item-date">${fechaTexto}</span>
            ${p.nota ? `<span class="entry-item-note">${p.nota}</span>` : ''}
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
    metaTexto = `Sin fecha · sugerido ${formatearMonto(f.sugeridoMensual, moneda)}/mes`;
  }

  return `
    <div class="fondo-card ${compacta ? 'fondo-card-compacta' : ''}">
      <div class="fondo-head">
        <div class="fondo-title">
          <strong>${escaparHTML(f.nombre)}</strong>
          <span class="entry-item-category" style="background-color:${catColor}22;color:${catColor}">${escaparHTML(catNombre)}</span>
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
      ${f.nota ? `<p class="fondo-nota">${escaparHTML(f.nota)}</p>` : ''}
      ${compacta ? '' : `
        <div class="fondo-actions">
          <button type="button" class="btn btn-secondary btn-sm" data-fondo-edit="${f.id}">Editar</button>
          <button type="button" class="btn btn-link" data-fondo-delete="${f.id}">Eliminar</button>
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
  $('#confirm-message').textContent = `Se eliminará «${fondo.nombre}». Los movimientos y la categoría se conservan.`;
  $('#confirm-dialog').classList.remove('hidden');
  window._confirmCallback = () => {
    datos.fondos = (datos.fondos || []).filter((f) => f.id !== id);
    guardar(datos);
    renderizar();
    showToast('Fondo eliminado');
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
          <button type="button" class="btn btn-secondary btn-sm" data-regla-toggle="${r.id}">${r.activa ? 'Pausar' : 'Activar'}</button>
          <button type="button" class="btn btn-link" data-regla-delete="${r.id}">Eliminar</button>
        </div>
      </div>
    `;
  }).join('');
}

function abrirDialogRecurrentes() {
  renderizarListaReglas();
  $('#recurrentes-dialog').classList.remove('hidden');
}

function cerrarDialogRecurrentes() {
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

  // Movimientos recurrentes: administrar
  $('#recurrentes-manage-btn').addEventListener('click', abrirDialogRecurrentes);
  $('#recurrentes-close').addEventListener('click', cerrarDialogRecurrentes);
  $('#recurrentes-dialog').addEventListener('click', (e) => {
    if (e.target.id === 'recurrentes-dialog') cerrarDialogRecurrentes();
  });
  $('#recurrentes-list').addEventListener('click', (e) => {
    const toggle = e.target.closest('[data-regla-toggle]');
    if (toggle) {
      alternarRegla(toggle.dataset.reglaToggle);
      return;
    }
    const eliminar = e.target.closest('[data-regla-delete]');
    if (eliminar) confirmarEliminarRegla(eliminar.dataset.reglaDelete);
  });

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

    // Fondos: editar / eliminar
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
      window._confirmCallback();
      window._confirmCallback = null;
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

      if (action === 'moneda') cambiarMoneda();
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
            data-quick-cat="${c.id}" aria-pressed="${c.id === quickCategoriaId}">
      ${c.nombre}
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

// ============================================================================
// Formularios
// ============================================================================

function abrirFormIngreso(editId = null) {
  const form = $('#ingreso-form');
  const hoy = hoyLocal();

  if (editId) {
    const ing = datos.ingresos.find((i) => i.id === editId);
    if (!ing) return;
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
  const titulo = tipo === 'ingreso' ? '¿Eliminar ingreso?' : '¿Eliminar egreso?';
  const mensaje = 'Esta acción no se puede deshacer.';

  $('#confirm-title').textContent = titulo;
  $('#confirm-message').textContent = mensaje;
  $('#confirm-dialog').classList.remove('hidden');

  window._confirmCallback = () => {
    if (tipo === 'ingreso') {
      datos.ingresos = datos.ingresos.filter((i) => i.id !== id);
    } else if (tipo === 'egreso') {
      datos.egresos = datos.egresos.filter((e) => e.id !== id);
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
          guardar(datos);
          renderizar();
          showToast('Datos reemplazados');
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
