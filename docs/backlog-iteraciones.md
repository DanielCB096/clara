# Backlog de iteraciones — Clara (edición pareja)

Notas de cosas detectadas por el usuario o pendientes técnicos, para revisar en
la siguiente iteración. No se implementan en la iteración en curso salvo que se
indique.

## ✅ Hecho en v2.2.0 — Fondos: abonar y retirar saldo directo (reportado 2026-12-28)

**Problema original:** en la pestaña Fondos no había un botón visible para
"meterle más saldo" a un fondo; solo crecía registrando un **egreso en la
categoría vinculada**.

**Implementado (2026-12-28):**
- Botones **+ Abonar**, **− Retirar** e **Historial** en cada tarjeta de fondo
  (pestaña Fondos y dashboard).
- Modal con monto, fecha (hoy por defecto, sin fechas futuras), persona
  (Común/Él/Ella), nota opcional y **saldo resultante en vivo**. No permite
  retirar más que el saldo actual del fondo.
- Colección **`fondoMovimientos[]`** (esquema v4, migración automática desde v3):
  `{ id, fondoId, tipo: 'abono' | 'retiro', monto (centavos, positivo), fecha, persona, nota, creadoEn, actualizadoEn }`.
  Se sincroniza como cualquier colección (unión por id, tres vías, conflictos
  marcados y tombstones `fondoMovimiento`).
- **Saldo del fondo = saldo inicial + egresos de su categoría vinculada + abonos − retiros.**
  Siempre calculado en memoria; nunca se guarda un saldo como verdad.
- **Un abono directo NO genera un egreso presupuestario** ni cambia el "queda
  libre" del mes.
- **Plan 2027:** el ahorro del mes = egresos de la categoría del fondo +
  abonos directos de ese fondo − retiros directos de ese fondo; se muestra en
  la nota del Plan. Los movimientos de otros fondos no cuentan.
- Historial por fondo con fecha, tipo, monto, persona y nota; para corregir un
  movimiento se elimina (queda tombstone) y se crea otro.
- Si dos teléfonos editan el mismo movimiento a la vez, la copia en conflicto
  se conserva marcada, **no suma al saldo ni al ahorro del mes** (para no
  contar dos veces) y el historial ofrece «Usar esta versión» o eliminarla;
  al elegirla se reemplaza el movimiento original con un sello nuevo.
- Al eliminar un fondo se eliminan también sus movimientos directos (con
  tombstones); los egresos y la categoría se conservan.
- Pruebas en `tests/fondos-mov.test.js` (creación/validación, migración v3→v4,
  saldo, Plan 2027, fusión 2 y 3 vías, tombstones, conflictos, respaldo).

**Actualización v2.3.0 (2026-12-28):** a pedido del usuario, para que el dinero movido se vea en Inicio:
- **+ Abonar** crea el movimiento de fondo **y un egreso vinculado** en la categoría del fondo (p. ej. «Ahorro Japón»): aparece en Balance, Egresos, «Tu semana», gastos por categoría/presupuesto y lista de Egresos (con distintivo «Fondo»).
- **− Retirar** crea el movimiento **y un ingreso vinculado** en la categoría «Retiro de fondos» (se crea sola si falta): aparece en Ingresos, Balance y «Tu semana».
- El fondo y el Plan 2027 excluyen el egreso vinculado de sus sumas (cuentan el abono una sola vez). El presupuesto de «Ahorro Japón» sí consume el abono.
- Al eliminar un movimiento desde el Historial (o eliminar el fondo) se eliminan también su egreso/ingreso vinculado con tombstones. Los egresos/ingresos vinculados no se editan ni borran desde sus listas; muestran el aviso de administrarlos en Fondos → Historial.
- Los movimientos creados antes de la 2.3.0 (sin `egresoId`/`ingresoId`) siguen como internos y el Historial los marca como «Movimiento interno»; se pueden convertir si se pide. **Hecho (2026-12-28):** en la nube se convirtieron los 4 movimientos existentes (3 abonos → egresos vinculados en «Ahorro Japón» y 1 retiro → ingreso vinculado en «Retiro de fondos»; documento en versión 46), sin cambiar el saldo del fondo ni el ahorro del mes.

**Sigue como opcional para después:**
- Botón "Repetir aporte del mes pasado" dentro del modal de abono.
- Permitir fondos sin categoría (saldo 100 % manual) para emergencia o respaldo.
- Desglose de egresos vinculados dentro del historial (hoy se administran en
  Egresos y solo se muestra su total).

## ✅ Hecho en v2.4.0 — Reglas recurrentes editables (pedido 2026-12-28)

- En **Dashboard → Movimientos recurrentes → Administrar**, cada regla tiene
  **Editar** además de Pausar/Activar y Eliminar.
- Se puede cambiar **monto, categoría, frecuencia, persona y nota** (el tipo
  ingreso/egreso y la fecha de inicio se conservan).
- Los cambios aplican a los **próximos movimientos** que genere la regla; los
  ya registrados no se tocan (el de este mes, si ya se generó, se edita desde
  Ingresos o Egresos). Se conservan `activa`, `omitidas`, `creadoEn` e `id`, y
  se actualiza `actualizadoEn` para que el cambio se sincronice.
- Función pura `actualizarReglaRecurrente(regla, cambios, opciones)` en
  `core.js` con validaciones y pruebas; formulario `#regla-form` dentro del
  diálogo de recurrentes.

## ✅ Hecho en v2.5.0 — Capturas de vuelos de referencia y comparador de cotizaciones

- En **Plan**, debajo de la tarjeta del Plan 2027, nueva sección **Vuelos de
  referencia**: muestra las dos capturas originales (GDL ⇄ LAX Volaris $12,391
  y LAX ⇄ NRT ZIPAIR/Singapore $37,369; total $49,760 para 2 pax) como
  archivos estáticos en `vuelos/` (cacheados por el Service Worker) con visor
  al tocarlas.
- **+ Nueva cotización**: ámbito (vuelos completos, GDL–LAX o LAX–NRT), precio,
  fecha, fechas de viaje, aerolínea, nota y captura opcional (se comprime a
  JPEG ≤1200 px y se guarda en `cotizacionesVuelo[]` como data URL).
- Cada cotización calcula y muestra **contra la referencia de su ámbito** y
  **contra la cotización anterior del mismo ámbito**: cuánto bajó/supió en
  pesos y porcentaje, con insignia verde/roja; comparación en vivo en el
  formulario antes de guardar. Colección `cotizacionesVuelo[]` en esquema v5,
  con fusión 2/3 vías, tombstones `cotizacionVuelo`, respaldo y validación.
- Pruebas en `tests/vuelos.test.js`. Recordatorio: actualizar ambos teléfonos
  antes de guardar cotizaciones (versiones anteriores no conocen el campo).

## ✅ Hecho en v2.6.0 — Recuperación de contraseña y pruebas UI con Playwright

- **Recuperar contraseña dentro de la app:** en **Cuenta y sincronización →
  ¿Olvidaste tu contraseña?** se pide el correo; Supabase envía el enlace de
  recuperación (`POST /auth/v1/recover` con `redirect_to`). Al abrir el enlace,
  la app detecta los tokens del hash (`#access_token=…&type=recovery`), pide la
  nueva contraseña (mínimo 8 caracteres, con confirmación) y la guarda con
  `PUT /auth/v1/user`. Funciones en `cloud.js`: `solicitarRecuperacionNube`,
  `restablecerPasswordNube`, `parsearHashAutenticacion`; pruebas unitarias y de
  interfaz.
- **Supabase URL Configuration:** Site URL = `https://clara-pareja.netlify.app`
  y Redirect URL = `https://clara-pareja.netlify.app/**`. Si no llega el correo
  (límite del servicio gratuito de Supabase), se restablece desde
  Authentication → Users.
- **Pruebas de interfaz con Playwright** (`e2e/clara.spec.js`): captura rápida
  y reflejo en Inicio; fondos con abono/retiro vinculados, bloqueo de edición
  del egreso vinculado y eliminación desde Historial; importación de semilla
  con Plan/Vuelos, cotización con captura y comparación, y edición de regla
  recurrente; solicitud y restablecimiento de contraseña con red simulada.
  Comandos: `npm run test:ui` (usa Chrome instalado, `channel: 'chrome'`) y
  `npm run test:all`. `playwright.config.js` levanta `server.mjs` solo e
  intercepta `cloud-config.json` para no tocar la nube real.

## Otros pendientes técnicos

- **Sincronización en tiempo real:** sincroniza al abrir, guardar, enfocar y
  cada 25 s; valorar Supabase Realtime después.
- **Despliegue automático desde GitHub:** ✅ hecho el 28-dic-2026. El proyecto
  `clara-pareja` quedó enlazado al repo `DanielCB096/clara` (rama `main`,
  publish `.`); cada push a `main` publica automáticamente (deploy inicial
  verificado con `main@00e6ab6`). Los cambios en `plan-2027` se integran a
  `main` con fast-forward para que salgan a producción.
- **Compactación de tombstones:** no purgar en el piloto; hacerlo solo cuando
  ambos dispositivos hayan confirmado versiones posteriores.
