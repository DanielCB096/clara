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
- **Exportar/importar** una copia JSON para cambiar de dispositivo.
- Modo claro/oscuro, interfaz en español y funcionamiento sin red.

## Frontera con el negocio

Clara es para el bolsillo del dueño, **no** para la operación del negocio:

- No lee la base de POSale ni de Centro Fit.
- No sincroniza ventas, caja, inventario ni nómina.
- No comparte datos con empleados ni con soporte.
- Si el dueño retira utilidades, las registra aquí como un ingreso personal de forma explícita.

## Privacidad y datos

- Una sola copia local en `localStorage`.
- Sin cuentas, analítica, CDNs ni peticiones de datos.
- Si se borra el almacenamiento del navegador o se cambia de teléfono sin exportar, los datos se pierden.
- **Exporta una copia con frecuencia**; el archivo JSON es la única recuperación.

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
- `core.js`: lógica de finanzas, migraciones y respaldo.
- `sw.js`: caché offline.
- `offline.html`: respaldo si aún no hay caché.
- `manifest.webmanifest`: instalación y metadatos PWA.
- `tests/`: 62 pruebas de la lógica principal.

## Roadmap

Las mejoras de la versión 1.2 y su criterio de éxito están en
[`docs/roadmap-1.2.md`](docs/roadmap-1.2.md).

## Límites conocidos

- Sin sincronización entre dispositivos; se usa exportar/importar.
- Sin cuentas bancarias ni conciliación automática.
- Sin CFDI ni funciones fiscales.
- Sin backend: no hay usuarios, roles ni recuperación remota.

## Estado

Versión **1.1.0**. Incluye recordatorio de respaldo y persistencia de almacenamiento. Producto independiente del catálogo SistemaMaestro; no forma
parte del núcleo de POSale ni de Centro Fit.
