# Clara — finanzas personales offline

Clara es una **PWA de finanzas personales** para el dueño de un pequeño negocio.
Funciona sin registro, sin servidor y sin conexión: los datos viven únicamente en
el teléfono o la computadora donde se usa.

## Qué resuelve

- Registrar **ingresos** y **egresos** personales, separados de la caja del negocio.
- **Presupuestos por categoría** con aviso cuando se acerca o se pasa el límite.
- **Pendientes** con fecha límite y estado.
- **Reglas recurrentes** de ingresos **y egresos** (semanal, quincenal o mensual), con pantalla para pausarlas, reactivarlas o eliminarlas. Los gastos fijos (renta, servicios, suscripciones) se registran solos al abrir la app.
- **Resumen mensual**: balance, gastos por categoría y próximos pendientes.
- **Cierre semanal**: lo que entró, lo que salió, lo que queda libre, comparación con la semana anterior y presupuestos al 80 %.
- **Captura rápida**: botón flotante, monto primero, categorías frecuentes, ¿quién? (Común / Dani 🐥 / Pris ❤️) y repetir el último movimiento.
- **Por persona**: cada ingreso o egreso puede marcarse como Común, Dani 🐥 o Pris ❤️; el dashboard muestra ingresos, egresos y balance del mes por persona.
- **Fondos**: metas de ahorro vinculadas a una categoría de egreso (por ejemplo, Fondo Japón ← Ahorro Japón). El fondo suma su saldo inicial más todos los egresos de esa categoría, muestra avance, faltante y cuánto sugerir por mes según la fecha meta.
- **Exportar/importar** una copia JSON con huella de integridad para cambiar de dispositivo.
- **Exportar CSV** de todos los movimientos (fecha, tipo, categoría, monto, persona, nota) para Excel o Google Sheets.
- **Probar un respaldo** antes de necesitarlo y compartirlo a WhatsApp o correo desde el teléfono.
- **Modo ejemplo** para explorar la app sin guardar nada.
- Funciona **sin conexión** después de la primera visita, con aviso de nueva versión.
- Modo claro/oscuro e interfaz en español.

## Plan en pareja y nube opcional (v2.1.0)

- **Pestaña Plan** (antes Pendientes) con tres bloques:
  - **Plan 2027:** meta de ahorro del mes según los tramos del plan (enero
    $4,000; febrero-marzo $6,000; desde abril $7,000), ahorro real del mes y
    avance del Fondo Japón. También aparece como tarjeta en el dashboard.
  - **Peso y medidas:** registros de peso (kg) y cintura (cm) para Dani 🐥 y Pris ❤️,
    con resumen de peso/cintura actual y cambio desde el primer registro.
  - **Checklist del viaje:** lista marcable con progreso (18 elementos en la
    semilla); se pueden agregar y eliminar propios.
  - **Vuelos de referencia y cotizaciones (v2.5.0):** debajo del Plan 2027 se
    muestran las dos capturas de referencia (GDL ⇄ LAX Volaris $12,391 y
    LAX ⇄ NRT ZIPAIR/Singapore $37,369; total **$49,760** para 2 pax). Toca una
    imagen para verla en grande. Con **+ Nueva cotización** se guarda precio,
    fecha, fechas de viaje, aerolínea, nota y una captura opcional (se comprime
    y se guarda en el documento); cada cotización muestra si **bajó o subió**
    contra la referencia de su ámbito (total o por tramo) y contra la
    cotización anterior del mismo ámbito. Se guardan en `cotizacionesVuelo[]`
    (esquema v5) y se sincronizan; las imágenes de referencia viven en
    `vuelos/` y las cachea el Service Worker.
- **Nombres visibles (v2.2.1):** la pareja aparece como **Dani 🐥** y
  **Pris ❤️** en selectores, captura rápida, resúmenes, salud, historial,
  CSV y en los nombres de categorías/reglas de la semilla. Los ids internos
  (`el`, `ella`) se conservan para no romper datos ni sincronización.
- **Recurrentes editables (v2.4.0):** en Dashboard → **Movimientos recurrentes
  → Administrar**, cada regla tiene **Editar** (monto, categoría, frecuencia,
  persona y nota), además de pausar/activar y eliminar. Los cambios aplican a
  los próximos movimientos que genere la regla; los ya registrados se
  conservan (si el de este mes ya se generó, edítalo desde Ingresos o Egresos).
- **Cuentas y datos compartidos (opcional):** Configuración → **Cuenta y
  sincronización**. Con un proyecto gratuito de Supabase, cada uno inicia
  sesión con su correo y los dos comparten el mismo documento (movimientos,
  fondos, plan, salud, viaje). Si no hay `cloud-config.json`, la app sigue
  siendo 100 % local. Guía paso a paso: [`docs/nube-cuentas.md`](docs/nube-cuentas.md)
  y [`supabase/schema.sql`](supabase/schema.sql).
- **Recuperar contraseña (v2.6.0):** en **Cuenta y sincronización →
  ¿Olvidaste tu contraseña?** se escribe el correo y Supabase envía un enlace
  de recuperación; al abrirlo, Clara pide la nueva contraseña (mínimo 8
  caracteres) y la guarda. Requiere tener configurados el Site URL
  (`https://clara-pareja.netlify.app`) y la Redirect URL
  (`https://clara-pareja.netlify.app/**`) en Supabase → Authentication → URL
  Configuration. Si el correo no llega, se puede restablecer a mano desde el
  panel de Supabase (Authentication → Users).
- **Pruebas:** `npm test` (lógica, Node) y `npm run test:ui` (interfaz con
  **Playwright** usando el Chrome instalado; levanta el servidor local solo e
  intercepta `cloud-config.json` para no tocar la nube real). `npm run test:all`
  corre ambas.
- **Sincronización sin servidor propio:** la app baja el documento y su versión,
  fusiona en **tres vías** (base = última copia sincronizada) y guarda con una
  **RPC condicional** (`guardar_clara_doc`); si otro teléfono escribió antes,
  reintenta. Los conflictos del mismo registro se conservan marcados
  (`-conflicto-…`) en vez de perderse; los borrados viajan como tombstones
  persistentes. Sin conexión sigue guardando local y reintenta al volver
  internet, al enfocar la app y cada 25 s. Si el teléfono está vacío y la nube
  tiene datos, pregunta antes de adoptarlos.
- **Fondos con abonos y retiros vinculados al presupuesto (v2.3.0):** cada
  tarjeta de fondo (pestaña Fondos y dashboard) tiene **+ Abonar**, **− Retirar**
  e **Historial**. El saldo se calcula siempre:
  `saldo inicial + egresos manuales de la categoría vinculada + abonos − retiros`.
  **+ Abonar** crea el movimiento de fondo y además un **egreso en la categoría
  vinculada** (p. ej. «Ahorro Japón»); **− Retirar** crea un **ingreso en
  «Retiro de fondos»**. Así el dinero se ve en Inicio (Balance, Egresos/Ingresos,
  Tu semana, presupuesto) y en las listas, sin contarse dos veces: el fondo y
  el Plan 2027 excluyen el egreso vinculado de sus sumas porque ya cuentan el
  abono (ahorro del mes = egresos manuales de la categoría + abonos − retiros).
  Los movimientos viven en `fondoMovimientos[]` con `egresoId`/`ingresoId`, se
  sincronizan con tombstones y al eliminarlos desde el Historial se eliminan
  también su egreso/ingreso vinculado (y los egresos/ingresos vinculados no se
  editan ni borran desde sus listas: se administran desde el Historial). Los
  movimientos anteriores a la 2.3.0 sin vínculo siguen siendo internos. Si dos
  teléfonos editan el mismo movimiento a la vez, la copia en conflicto se
  conserva marcada, **no suma al saldo** y el historial permite «Usar esta
  versión» o eliminarla. Ver
  [`docs/backlog-iteraciones.md`](docs/backlog-iteraciones.md) y el diseño
  acordado con las IAs en
  [`docs/consulta-ias-nube-2026-12-28.md`](docs/consulta-ias-nube-2026-12-28.md).

## Edición Pareja — Plan 2027 (v2.0.0)

Esta versión agrega lo necesario para llevar las finanzas de la pareja y el plan
de ahorro de Japón 2027-2028:

- **Persona** (`comun`, `el`, `ella`) en ingresos, egresos y reglas recurrentes.
  Los datos v1 se migran solos a `comun`.
- **Reglas recurrentes de egreso** además de las de ingreso. Tienen `tipo`
  (`ingreso` / `egreso`) y `persona`; se administran desde el dashboard.
- **Fondos** con `saldoInicial`, `objetivo`, `fechaObjetivo` y `categoriaId`.
  No requieren captura extra: cada egreso en la categoría vinculada suma al fondo.
- **Exportación CSV** desde Configuración → «Exportar CSV (Excel)».
- **Semilla del plan** en [`semilla/plan-2027.json`](semilla/plan-2027.json): un
  respaldo verificable con las categorías, los presupuestos del plan, las reglas
  de sueldo y gastos fijos, el Fondo Japón ($8,000 iniciales, meta $123,000 al
  15-may-2028), el fondo **Emergencias coche** ($500 iniciales, meta $10,000,
  alimentado con una regla mensual de $500 en la categoría «Emergencias coche»
  —antes Mantenimiento coche—) y los pendientes de las compuertas. Se regenera
  con `node scripts/generar-semilla-plan-2027.mjs`.

### Cómo usar la semilla

1. `npm start` y abre <http://localhost:4173>.
2. En el primer uso elige tu moneda y pulsa **Comenzar** (no uses el modo ejemplo
   para importar).
3. Abre **Configuración (⚙️) → Importar datos** y elige `semilla/plan-2027.json`.
4. En el aviso escribe **1** para reemplazar todo (si partes de cero) o **2**
   para fusionar. Con **1** quedan también los presupuestos y las reglas.
5. Revisa que las reglas se generen al abrir la app a partir de enero de 2027:
   sueldo de él ($18,300), renta, consultorio, luz, internet, celular, seguro,
   gasolina, mantenimiento y suscripciones. El ahorro mensual se registra a mano
   en la categoría **Ahorro Japón** y el Fondo Japón sube solo.

> Los presupuestos de la semilla son los del plan desde abril de 2027 (total
> $36,967/mes). En enero el foco es medir; en febrero-marzo la meta de ahorro es
> $6,000 y desde abril $7,000 (puedes editar el presupuesto de «Ahorro Japón» con
> el lápiz ✏️ del dashboard).

## Frontera con el negocio

Clara es para el bolsillo del dueño, **no** para la operación del negocio:

- No lee la base de POSale ni de Centro Fit.
- No sincroniza ventas, caja, inventario ni nómina.
- No comparte datos con empleados ni con soporte.
- Si el dueño retira utilidades, las registra aquí como un ingreso personal de forma explícita.

## Privacidad y datos

- Una sola copia local en `localStorage`, con escritura verificada y una copia interna antes de cada migración.
- Si el documento se daña, Clara no lo sobrescribe: ofrece restaurar la copia interna o importar un respaldo.
- Si el documento viene de una versión más nueva, no se abre para no degradarlo.
- Sin cuentas, analítica, CDNs ni peticiones de datos.
- La copia exportada lleva una huella que detecta archivos incompletos o alterados; los respaldos antiguos se aceptan como no verificados.
- Si se borra el almacenamiento del navegador o se cambia de teléfono sin exportar, los datos se pierden.
- **Exporta una copia con frecuencia**; el archivo JSON es la réplica fuera del dispositivo.

## Desarrollo local

Requiere Node.js 18 o posterior.

```bash
npm start
```

En PowerShell, si Windows bloquea el script `npm.ps1`, usa `npm.cmd start`.
Abre <http://localhost:4173>.

Comprobaciones:

```bash
npm test
npm run check
```

Para probar el service worker en local, abre <http://localhost:4173/?sw=1>.
Sin ese parámetro no se registra en `localhost`, para no servir versiones viejas
mientras se edita.

## Instalar en el teléfono

No uses la IP local para la instalación definitiva: los navegadores solo activan
el service worker en HTTPS. Publica la carpeta en un alojamiento estático
(Netlify, Cloudflare Pages, GitHub Pages) y abre la dirección HTTPS en el
teléfono.

1. Abre la URL HTTPS con conexión.
2. Espera a que Clara prepare la caché.
3. En Android, pulsa **Instalar**; en iPhone, **Compartir → Añadir a pantalla de inicio**.
4. Ábrela una vez con conexión y comprueba que el aviso de preparación desaparece.
5. Activa el modo avión y vuelve a abrirla: debe funcionar sin red.

## Estructura

- `index.html`: interfaz accesible.
- `styles.css`: diseño móvil primero y temas.
- `app.js`: estado, renderizado e interacciones.
- `core.js`: lógica de finanzas, migraciones y validación.
- `storage.js`: escritura verificada, copia previa y recuperación.
- `sw.js`: caché offline.
- `offline.html`: respaldo si aún no hay caché.
- `manifest.webmanifest`: instalación y metadatos PWA.
- `cloud.js`: cliente mínimo de Supabase Auth + PostgREST para la nube opcional (sin SDK).
- `cloud-config.json`: URL y clave pública (*publishable* o `anon`) del proyecto Supabase; vacío = modo local.
- `supabase/schema.sql`: tablas, RLS y lista de miembros para la nube.
- `tests/`: pruebas de la lógica, el almacenamiento, la recuperación, los respaldos, el cierre semanal, personas, fondos, reglas de egreso, CSV, la semilla, plan/salud/viaje, cotizaciones de vuelos, fusión en la nube y cliente de nube (incluida la recuperación de contraseña).
- `e2e/` y `playwright.config.js`: pruebas de interfaz con Playwright (captura rápida, fondos vinculados, semilla con vuelos y recurrentes, recuperación de contraseña).
- `semilla/plan-2027.json`: respaldo verificable con categorías, presupuestos, reglas, Fondo Japón, Plan 2027, checklist del viaje y pendientes.
- `scripts/generar-semilla-plan-2027.mjs`: regenera la semilla.

## Roadmap

El roadmap y su criterio de éxito están en [`docs/roadmap-1.2.md`](docs/roadmap-1.2.md).
El plan del piloto está en [`docs/piloto-clara.md`](docs/piloto-clara.md).
El benchmark de almacenamiento está en [`docs/benchmark-almacenamiento.md`](docs/benchmark-almacenamiento.md).
El diseño del service worker está en [`docs/service-worker.md`](docs/service-worker.md).

## Límites conocidos

- La sincronización entre teléfonos es **opcional** y depende de un proyecto
  Supabase configurado en `cloud-config.json`; sin él (o sin internet) se usa
  exportar/importar como antes. No hay tiempo real: sincroniza al abrir, al
  guardar, al enfocar la app y cada 25 s.
- Sin cuentas bancarias ni conciliación automática.
- Sin CFDI ni funciones fiscales.
- La nube usa Supabase Auth con recuperación de contraseña por correo dentro de
  la app (v2.6.0) y contraseñas únicas por persona; si el correo de recuperación
  no llega, se puede restablecer desde el panel de Supabase.
- La recuperación por correo depende del servicio de correo de Supabase (en el
  plan gratuito tiene límite de envíos por hora); si se alcanza el límite, hay
  que esperar unos minutos o restablecer desde el panel.
- En iPhone, el sistema puede borrar el almacenamiento de una PWA sin uso; el respaldo externo sigue siendo obligatorio.
- Los tokens de sesión viven en `localStorage`; la CSP y el escape de todo texto
  reducen el riesgo de XSS, pero conviene usar el navegador sin extensiones
  dudosas.
- Si se edita el mismo registro a la vez en los dos teléfonos, se conservan
  ambas versiones (una marcada como conflicto) para revisarlas a mano.

## Estado

Versión **2.6.0** (edición pareja, esquema v5), publicada en
<https://clara-pareja.netlify.app> con Supabase. El proyecto de Netlify está
enlazado al repositorio de GitHub `DanielCB096/clara` (rama `main`, publish
`.`): cada push a `main` publica automáticamente (y los cambios de la rama
`plan-2027` se integran a `main` con fast-forward). Incluye lo de 2.0.0 más la
pestaña Plan (metas de ahorro, peso/medidas y checklist del viaje), la nube
opcional con cuentas para compartir datos entre los dos (Supabase + Netlify; ver
`docs/nube-cuentas.md`) y **abonar / retirar directo en cada fondo** con
historial. La 2.1.1 corrige la comparación de documentos para que el orden de
llaves que devuelve Postgres/jsonb no provoque subidas ni duplicados de
conflicto; la 2.1.2 evita perder una captura hecha mientras la sincronización
estaba en curso (se fusiona contra la foto inicial y se reintenta); la 2.2.0
agrega `fondoMovimientos[]` (migración automática v3 → v4) y suma abonos −
retiros al saldo del fondo y al ahorro del mes del Plan 2027; la 2.2.1 muestra
a la pareja como **Dani 🐥** y **Pris ❤️** en toda la interfaz (ids internos
intactos) y actualiza los nombres visibles equivalentes en la semilla y en la
nube; la 2.2.2 quita de la app las menciones al respaldo personal de $50,000
(nota del Fondo Japón y notas de los pendientes del viaje); la 2.3.0 hace que
cada abono se registre también como egreso en la categoría del fondo y cada
retiro como ingreso en «Retiro de fondos», para que el movimiento se vea en
Inicio y en el presupuesto sin contar dos veces en el fondo ni en el Plan; la
2.4.0 permite **editar las reglas recurrentes** (monto, categoría, frecuencia,
persona y nota) sin perder los movimientos ya generados; la 2.4.1 reasigna el
presupuesto de $500 de «Mantenimiento coche» al nuevo fondo **Emergencias
coche** (meta $10,000, $500/mes mediante una regla recurrente en la categoría
«Emergencias coche») y las tarjetas de fondos sin fecha meta ya no muestran un
“sugerido mensual” engañoso; la 2.5.0 agrega las capturas de vuelos de
referencia dentro de Plan y las cotizaciones nuevas con comparación de precio,
con `cotizacionesVuelo[]` en el esquema v5; la 2.6.0 agrega la recuperación de
contraseña por correo dentro de la app y las pruebas de interfaz con Playwright
(`e2e/`). Producto independiente del catálogo SistemaMaestro; no forma parte
del núcleo de POSale ni de Centro Fit.
