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
- **Captura rápida**: botón flotante, monto primero, categorías frecuentes, ¿quién? (Común / Él / Ella) y repetir el último movimiento.
- **Por persona**: cada ingreso o egreso puede marcarse como Común, Él o Ella; el dashboard muestra ingresos, egresos y balance del mes por persona.
- **Fondos**: metas de ahorro vinculadas a una categoría de egreso (por ejemplo, Fondo Japón ← Ahorro Japón). El fondo suma su saldo inicial más todos los egresos de esa categoría, muestra avance, faltante y cuánto sugerir por mes según la fecha meta.
- **Exportar/importar** una copia JSON con huella de integridad para cambiar de dispositivo.
- **Exportar CSV** de todos los movimientos (fecha, tipo, categoría, monto, persona, nota) para Excel o Google Sheets.
- **Probar un respaldo** antes de necesitarlo y compartirlo a WhatsApp o correo desde el teléfono.
- **Modo ejemplo** para explorar la app sin guardar nada.
- Funciona **sin conexión** después de la primera visita, con aviso de nueva versión.
- Modo claro/oscuro e interfaz en español.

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
  15-may-2028) y los pendientes de las compuertas. Se regenera con
  `node scripts/generar-semilla-plan-2027.mjs`.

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
- `tests/`: 110 pruebas de la lógica, el almacenamiento, la recuperación, los respaldos, el cierre semanal, personas, fondos, reglas de egreso, CSV y la semilla.
- `semilla/plan-2027.json`: respaldo verificable con categorías, presupuestos, reglas, Fondo Japón y pendientes del plan.
- `scripts/generar-semilla-plan-2027.mjs`: regenera la semilla.

## Roadmap

El roadmap y su criterio de éxito están en [`docs/roadmap-1.2.md`](docs/roadmap-1.2.md).
El plan del piloto está en [`docs/piloto-clara.md`](docs/piloto-clara.md).
El benchmark de almacenamiento está en [`docs/benchmark-almacenamiento.md`](docs/benchmark-almacenamiento.md).
El diseño del service worker está en [`docs/service-worker.md`](docs/service-worker.md).

## Límites conocidos

- Sin sincronización entre dispositivos; se usa exportar/importar.
- Sin cuentas bancarias ni conciliación automática.
- Sin CFDI ni funciones fiscales.
- Sin backend: no hay usuarios, roles ni recuperación remota.
- En iPhone, el sistema puede borrar el almacenamiento de una PWA sin uso; el respaldo externo sigue siendo obligatorio.
- Los datos no se sincronizan entre teléfonos: un solo dispositivo a la vez.

## Estado

Versión **2.0.0** (edición pareja, esquema v2). Incluye lo de 1.5.1 más persona
en movimientos, egresos recurrentes administrables, fondos vinculados a
categoría, exportación CSV y la semilla del Plan 2027. Producto independiente del
catálogo SistemaMaestro; no forma parte del núcleo de POSale ni de Centro Fit.
