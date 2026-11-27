# Service worker y actualizaciones — Clara

**Estado:** implementado en 1.5.0; verificado en local con `?sw=1`.
**Objetivo:** que Clara abra sin red y que una actualización nunca mezcle HTML
nuevo con JavaScript viejo.

## Diseño

- **Precache atómico:** cada versión del SW guarda su propio `CACHE_NAME`
  (`clara-shell-vN`) con todo el shell. Si un archivo falla, la instalación
  falla y se conserva la versión anterior.
- **Sin `skipWaiting()` automático:** el SW nuevo queda en `waiting`. La página
  abierta sigue con su versión hasta que la persona acepta actualizar.
- **Navegación cache-first:** `index.html` sale del mismo caché versionado que
  los JS y CSS. Así nunca se carga un HTML de una versión con assets de otra.
- **Aviso explícito:** al detectar un SW en espera aparece
  “Hay una versión nueva de Clara · Actualizar”.
- **Una sola recarga:** al aceptar se envía `{ type: 'SKIP_WAITING' }`; el SW
  activa, borra cachés viejas y `controllerchange` recarga una vez.
- **Comprobación de updates:** al cargar se llama `registration.update()` para
  no esperar al ciclo del navegador.
- **Limpieza:** al activar se eliminan todos los cachés con otro nombre.
- **Desarrollo:** en `localhost` el SW solo se registra con `?sw=1`, para no
  servir versiones viejas mientras se edita. En HTTPS se registra siempre.

## Por qué no hay hash en los nombres de archivo (todavía)

El precache atómico y la navegación desde el mismo caché ya garantizan que
HTML, CSS y JS sean de la misma versión. Los nombres con hash (`app.3fa9c.js`)
son la solución más fuerte, pero requieren un paso de build que Clara no tiene.
Se adoptarán si aparece un despliegue parcial o un CDN que cachee distinto.

## Rollback

1. Volver a desplegar el `sw.js` anterior con un `CACHE_NAME` nuevo.
2. Los usuarios con la versión mala reciben el aviso y al aceptar vuelven al
   código anterior.
3. Los datos no se tocan: si una versión vieja encuentra un esquema más nuevo,
   la app se niega a abrirlo y ofrece la pantalla de recuperación.

No hay rollback automático por “latido de arranque”: agrega complejidad y el
fallo más probable (asset faltante) ya lo cubre la instalación atómica.

## Verificación realizada

- Registro y control en `http://localhost:4173/?sw=1`.
- Modo avión + recarga: la app abre y muestra la bienvenida desde caché.
- Cambio de `CACHE_NAME` a v10 con la app abierta: aparece el aviso.
- Aceptar: se activa v10, se borra v9 y la página recarga una vez.
- Volver a v9 y aceptar: regresa sin dejar cachés huérfanas.
- Sin `?sw=1` en localhost no se registra nada (desarrollo limpio).

## Criterios de aceptación en un teléfono real

- [ ] Primera visita online → instalar → modo avión → abre, captura y muestra el cierre.
- [ ] Cerrar y reabrir el teléfono sin red → sigue funcionando.
- [ ] Publicar una versión nueva → aparece el aviso → actualizar → una sola recarga.
- [ ] Un asset 404 en la versión nueva no rompe la versión que ya funcionaba.
- [ ] Los datos siguen intactos tras actualizar y tras volver a una versión anterior.

## Límites

- iOS puede purgar el almacenamiento de una PWA sin uso; el respaldo externo
  sigue siendo obligatorio.
- El SW no sustituye el respaldo: si se borra el almacenamiento, se restauran
  los datos desde el archivo exportado.
- La revisión de actualización depende de que el navegador consulte `sw.js`;
  el aviso puede tardar si la app queda abierta muchos días.
