# Clara — finanzas personales offline

Clara es una **PWA de finanzas personales** para el dueño de un pequeño negocio.
Funciona sin registro, sin servidor y sin conexión: los datos viven únicamente en
el teléfono o la computadora donde se usa.

## Qué resuelve

- Registrar **ingresos** y **egresos** personales, separados de la caja del negocio.
- **Presupuestos por categoría** con aviso cuando se acerca o se pasa el límite.
- **Pendientes** con fecha límite y estado.
- **Reglas recurrentes** de ingresos (semanal, quincenal o mensual).
- **Resumen mensual**: balance, gastos por categoría y próximos pendientes.
- **Cierre semanal**: lo que entró, lo que salió, lo que queda libre, comparación con la semana anterior y presupuestos al 80 %.
- **Captura rápida**: botón flotante, monto primero, categorías frecuentes y repetir el último movimiento.
- **Exportar/importar** una copia JSON con huella de integridad para cambiar de dispositivo.
- **Probar un respaldo** antes de necesitarlo y compartirlo a WhatsApp o correo desde el teléfono.
- **Modo ejemplo** para explorar la app sin guardar nada.
- Modo claro/oscuro, interfaz en español y funcionamiento sin red.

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
- `tests/`: 91 pruebas de la lógica, el almacenamiento, la recuperación, los respaldos y el cierre semanal.

## Roadmap

El roadmap y su criterio de éxito están en [`docs/roadmap-1.2.md`](docs/roadmap-1.2.md).
El benchmark de almacenamiento está en [`docs/benchmark-almacenamiento.md`](docs/benchmark-almacenamiento.md).

## Límites conocidos

- Sin sincronización entre dispositivos; se usa exportar/importar.
- Sin cuentas bancarias ni conciliación automática.
- Sin CFDI ni funciones fiscales.
- Sin backend: no hay usuarios, roles ni recuperación remota.
- El service worker aún no se registra desde la app; la instalación offline real se validará al publicar en HTTPS.

## Estado

Versión **1.4.0**. Incluye captura rápida, red de seguridad de datos, respaldos verificables, modo ejemplo y cierre semanal. Producto independiente del catálogo SistemaMaestro; no forma
parte del núcleo de POSale ni de Centro Fit.
