# Despliegue de Clara

Clara es un sitio estático: no hay build, ni servidor, ni variables de entorno.
Solo se publica la carpeta del repositorio con HTTPS.

## Opción recomendada: Cloudflare Pages

1. Entra a <https://dash.cloudflare.com> → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. Autoriza GitHub y elige `DanielCB096/clara`.
3. Configuración:
   - **Framework preset:** None
   - **Build command:** *(vacío)*
   - **Build output directory:** `/`
4. Deploy. La URL queda como `https://clara.pages.dev` (o el nombre que elijas).
5. Verifica que `https://TU-DOMINIO/sw.js` responda con `Cache-Control: no-cache`.

`_headers` ya configura las cabeceras del service worker. Cloudflare Pages las
lee automáticamente.

## Alternativa: Netlify

1. <https://app.netlify.com> → **Add new site** → **Import an existing project**.
2. Elige el repositorio `clara`.
3. Build command vacío, publish directory `.` (lo define `netlify.toml`).
4. Deploy. Verifica `https://TU-DOMINIO/sw.js`.

## No recomendado: GitHub Pages

Funciona, pero **no permite cabeceras propias**: `sw.js` puede quedar cacheado y
retrasar actualizaciones. Si se usa:

- Publica la rama `main` desde **Settings → Pages**.
- La URL será `https://danielcb096.github.io/clara/`.
- Todas las rutas son relativas, así que la subruta funciona.
- Aun así, el aviso de actualización puede tardar; no es ideal para el piloto.

## Verificación después de publicar

- [ ] `https://TU-DOMINIO/` carga con candado y sin errores en consola.
- [ ] `navigator.serviceWorker.controller` no es `null` tras recargar.
- [ ] Instalar en Android y en iPhone (pantalla de inicio).
- [ ] Modo avión: abrir, capturar, cerrar y reabrir.
- [ ] Exportar por WhatsApp/correo y restaurar en otro navegador.
- [ ] Publicar un cambio trivial y comprobar el aviso “Hay una versión nueva”.
- [ ] Aceptar la actualización: una sola recarga y datos intactos.

## Dominio propio (opcional)

- Compra el dominio o usa uno existente.
- Cloudflare Pages → **Custom domains** → agrega `clara.tudominio.mx`.
- Espera el certificado HTTPS y repite la verificación.

## Actualizaciones

Cada release:

1. Sube la versión en `package.json`.
2. Cambia `CACHE_NAME` en `sw.js` (`clara-shell-vN`).
3. Commit, tag y push.
4. El hosting despliega; los usuarios ven el aviso y actualizan cuando quieran.

Los datos no se migran solos por publicar: siguen en el teléfono. Si cambia el
esquema, la app guarda una copia interna antes de migrar y rechaza versiones
futuras.
