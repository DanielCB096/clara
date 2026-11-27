# Checklist técnico del piloto

## Antes de publicar

- [ ] `npm test` → 91 pruebas verdes.
- [ ] `npm run check` → sin errores.
- [ ] Versión actualizada en `package.json`.
- [ ] `CACHE_NAME` actualizado en `sw.js`.
- [ ] `manifest.webmanifest` con nombre, colores e íconos correctos.
- [ ] Tag y push en `main`.

## Después de publicar (escritorio)

- [ ] HTTPS válido; sin errores en consola.
- [ ] `/sw.js` responde con `Cache-Control: no-cache`.
- [ ] Service worker activo tras recargar.
- [ ] Modo avión: la app abre y captura.
- [ ] Exportar y probar el respaldo.
- [ ] Publicar un cambio trivial y verificar el aviso de actualización.

## Android (Chrome)

- [ ] Instalar desde el menú.
- [ ] Abrir desde el ícono, no desde el navegador.
- [ ] Modo avión: abrir, capturar, cerrar y reabrir.
- [ ] Exportar por WhatsApp y restaurar en otro navegador.
- [ ] Actualización: aviso, una recarga, datos intactos.

## iPhone (Safari)

- [ ] Añadir a pantalla de inicio.
- [ ] Abrir desde el ícono.
- [ ] Modo avión: abrir, capturar, cerrar y reabrir.
- [ ] Exportar a Archivos/WhatsApp y restaurar.
- [ ] Revisar que el teclado numérico y el botón **+** no queden tapados.
- [ ] Confirmar que el aviso de instalación no aparece dentro de la app instalada.

## Durante el piloto

- [ ] Cada dueño tiene el respaldo del día 0.
- [ ] Llamadas días 3, 7 y 14 registradas.
- [ ] Datos en `seguimiento.csv`.
- [ ] Cero pérdidas de datos; si ocurre una, detener el piloto.
- [ ] No se agregan funciones nuevas.

## Cierre

- [ ] Métricas calculadas.
- [ ] Respaldos finales verificados.
- [ ] Decisión escrita: continuar, pivotar o detener.
