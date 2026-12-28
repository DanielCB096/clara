# Cuentas y datos compartidos (Supabase) + publicación en Netlify

**Objetivo:** que cada uno entre con su propia cuenta desde su teléfono y que los
dos vean y agreguen los mismos movimientos, fondos, plan, salud y checklist del
viaje. La app se publica en **Netlify**; las cuentas y la sincronización usan
**Supabase** (plan gratuito, sin servidor propio).

> Mientras no haya `cloud-config.json` con una URL y una clave válidas, Clara
> sigue funcionando 100 % local como hasta ahora. La nube es opcional.

## Estado actual (28-dic-2026)

- **App publicada:** <https://clara-pareja.netlify.app> (proyecto `clara-pareja`
  en Netlify, **enlazado al repo `DanielCB096/clara`**, rama `main`, publish
  `.`: cada push a `main` publica automáticamente). Versión
  actual **2.6.0** (esquema v5 con `fondoMovimientos[]` y
  `cotizacionesVuelo[]` para las cotizaciones de vuelos con captura; nombres
  visibles Dani 🐥 y Pris ❤️; sin menciones al respaldo personal de $50,000 en
  la app). Las capturas de referencia están en `vuelos/` como archivos
  estáticos (no ocupan espacio en el documento); las capturas nuevas se
  comprimen y se guardan como data URL dentro de la cotización. Incluye
  recuperación de contraseña por correo desde **Cuenta y sincronización**.
- **Recuperación de contraseña (Supabase URL Configuration):** el Site URL
  quedó en `https://clara-pareja.netlify.app` y la Redirect URL
  `https://clara-pareja.netlify.app/**` para que el enlace del correo regrese a
  la app y Clara pueda pedir la nueva contraseña. Si algún día cambian de
  dominio, actualicen ambos valores en Supabase → Authentication → URL
  Configuration. El correo usa el servicio incluido de Supabase (límite de
  envíos por hora en el plan gratuito); si no llega, se restablece desde
  Authentication → Users.
- **Actualizar ambos teléfonos antes de usar Abonar/Retirar o guardar cotizaciones de vuelos:** una app anterior a la 2.2 no conoce `fondoMovimientos[]` y una anterior a la 2.5 no conoce `cotizacionesVuelo[]`; al sincronizar los descartaría. En cada teléfono abre Clara con internet, pulsa **Actualizar** cuando aparezca el aviso (o recarga la página) y confirma que Plan ya muestra **Vuelos de referencia** y Fondos «+ Abonar» / «− Retirar» antes de capturar datos nuevos.
- **Supabase:** proyecto `clara` (`https://kvrvkhequpiznsokkihy.supabase.co`),
  esquema `supabase/schema.sql` aplicado, registro público desactivado, dos
  cuentas creadas y agregadas a `clara_miembros`.
- **Datos iniciales en la nube:** `semilla/plan-2027.json` (Plan 2027, 19
  presupuestos, 10 reglas, Fondo Japón, 18 puntos del checklist y 6 pendientes).
  Al iniciar sesión en un teléfono nuevo, elige **Usar los datos de la nube**.
- **Contraseñas de las dos cuentas:** están en
  `C:\Users\anxoD\.config\opencode\clara-cuentas.txt` (solo en esta computadora;
  no se suben al repo). Cámbialas si quieres desde Supabase → Authentication →
  Users.
- **Para actualizar la app:** hacer commit y push a `main` del repo
  `DanielCB096/clara`; Netlify publica solo en unos segundos (Deploys →
  “Deployed from the Netlify app”). Si se trabaja en `plan-2027`, integrar a
  `main` con fast-forward. Como respaldo, también se puede subir un paquete
  estático a mano en Deploys → arrastrar/soltar. El modo local y los respaldos
  JSON siguen funcionando igual.

## Arquitectura (en una frase)

- **Netlify** sirve los archivos estáticos de Clara (HTTPS, PWA instalable).
- **Supabase Auth** valida correo + contraseña de cada miembro.
- **Supabase Postgres** guarda **un solo documento JSON** (`clara_doc`, id
  `pareja`) con todos los datos de la casa. Un trigger de seguridad (RLS) solo
  deja leerlo/escribirlo a los correos de la lista `clara_miembros`.
- La app sincroniza: al abrir, al guardar (1.2 s después), al volver a la
  pestaña, al recuperar internet y cada 25 s. Si no hay internet, sigue
  guardando local y sube al volver la conexión. La fusión es por registro (gana
  la edición más reciente) y los borrados viajan como “tombstones”.

## Paso 1 — Crear el proyecto en Supabase (una vez)

1. Entra a <https://supabase.com/dashboard> → **New project** (plan gratis).
   Nombre: `clara` (o el que quieras). Región: la más cercana (p. ej. East US).
   Guarda la contraseña de la base de datos en un lugar seguro (no se usa en la
   app; solo para administración).
2. Espera a que el proyecto termine de aprovisionarse.

## Paso 2 — Crear la base y las reglas

1. En el proyecto: **SQL Editor → New query**.
2. Pega todo el contenido de [`supabase/schema.sql`](../supabase/schema.sql) y
   pulsa **Run**.
3. Eso crea `clara_doc`, `clara_miembros`, la función `es_miembro_clara()` y las
   políticas RLS. También inserta la fila vacía `pareja`.
4. **Authentication → Providers → Email**: deja activado *Email* y **desactiva
   “Allow new users to sign up”** (las cuentas se crean a mano; así nadie más
   puede registrarse).
5. **Authentication → Users → Add user → Create new user**: crea las dos
   cuentas (la tuya y la de tu pareja) con correo y contraseña.
   Marca **Auto Confirm User** en ambas para que no pidan confirmar el correo.
6. Copia los dos correos y ejecuta en SQL Editor (cambiando los correos):

   ```sql
   insert into public.clara_miembros (user_id, email)
   select id, email from auth.users
   where email in ('correo1@ejemplo.com', 'correo2@ejemplo.com')
   on conflict (user_id) do nothing;

   select email, creado_en from public.clara_miembros order by creado_en;
   ```

   Deben aparecer exactamente los dos correos. Si falta uno, esa cuenta verá
   “No se pudo leer la nube” (RLS la bloquea, como debe ser).

## Paso 3 — Copiar la configuración pública

1. En Supabase: **Project Settings → API** (o **Data API**).
2. Copia **Project URL** y la clave **publishable** (`sb_publishable_…`, en
   *Project Settings → API Keys*) o la **anon** heredada (*Legacy API keys*).
   Ambas funcionan en el campo `anonKey` de `cloud-config.json`.
   > Esas claves son públicas por diseño: van en el navegador y RLS protege los
   > datos. **Nunca** pongas aquí la clave `secret`/`service_role` ni la
   > contraseña de la base.
3. Edita [`cloud-config.json`](../cloud-config.json):

   ```json
   {
     "url": "https://TU-PROYECTO.supabase.co",
     "anonKey": "sb_publishable_TU-CLAVE-PUBLICA",
     "docId": "pareja"
   }
   ```

4. Haz commit y push de ese archivo (o edítalo directamente en Netlify si
   publicas sin Git).

## Paso 4 — Publicar en Netlify

1. Sube la rama con los cambios a GitHub (rama `main`; si se trabaja en
   `plan-2027`, abre el PR y fusiónalo a `main` después de revisar).
2. En <https://app.netlify.com>: **Add new project → Import an existing
   project → GitHub → DanielCB096/clara**.
3. Configuración:
   - **Branch to deploy:** `main`
   - **Build command:** vacío
   - **Publish directory:** `.` (ya está en `netlify.toml`)
4. **Deploy**. La URL queda como `https://<nombre>.netlify.app`.
5. Comprobaciones:
   - Abre `https://<nombre>.netlify.app` (candado).
   - Instálala en el teléfono (Android: Instalar; iPhone: Compartir → Añadir a
     pantalla de inicio).
   - Ajustes (⚙️) → **Cuenta y sincronización** → inicia sesión con la cuenta 1.
   - En el otro teléfono, instala la app e inicia sesión con la cuenta 2.
   - Agrega un gasto en el teléfono 1; en el teléfono 2 pulsa **Sincronizar
     ahora** (o espera 25 s / vuelve a la app) y debe aparecer.
   - Prueba el modo avión: debe dejar registrar; al volver internet, sincroniza.

> En Netlify puedes activar **Deploy Previews**; cada push a una rama genera una
> URL de vista previa. Para producción usa `main`.

## Primer uso con la semilla

- La nube de la pareja ya quedó cargada con `semilla/plan-2027.json` (Plan 2027,
  presupuestos, reglas, Fondo Japón, checklist del viaje y pendientes), así que
  en cada teléfono basta con: abrir la URL → elegir moneda y **Comenzar** →
  Ajustes → **Cuenta y sincronización** → iniciar sesión → pulsar **Usar los
  datos de la nube** cuando la app pregunte (el teléfono está vacío y la nube
  tiene datos).
- Si prefieres cargar la semilla desde cero en un teléfono: importa
  `semilla/plan-2027.json` con **Reemplazar todo** (elige `1`) y luego inicia
  sesión.
- Si ambos ya tienen datos locales: al iniciar sesión se **fusionan** en tres
  vías (no se pierde lo que cada uno haya capturado).
- **Reemplazar todo** en un dispositivo con sesión queda marcado como
  `reemplazadoEn`; el otro dispositivo adopta el reemplazo en su siguiente
  sincronización (no resucita datos viejos). Úsalo con cuidado.

## Seguridad y privacidad (leer)

- Los datos de la casa (montos, notas, pesos) se guardan en Supabase. Supabase
  los cifra en tránsito (HTTPS) y en reposo, pero **no es cifrado de extremo a
  extremo**: el administrador del proyecto (tú) podría verlos en la base. Es
  información financiera y de salud: usen contraseñas fuertes y únicas.
- La clave `anon` no da acceso por sí sola: sin sesión válida y sin estar en
  `clara_miembros`, RLS bloquea todo. La protección real es RLS + la allowlist,
  no ocultar la URL.
- Los tokens de sesión viven en `localStorage` (concesión habitual en una SPA
  sin backend). Por eso es importante la CSP y que todo texto se pinte
  escapado; aun así, un XSS podría leerlos: no instalen la app en un navegador
  con extensiones dudosas y usen contraseñas únicas.
- Cualquiera de los dos miembros puede leer y escribir el documento compartido;
  no hay roles distintos.
- No hay recuperación de contraseña dentro de la app; si alguien la olvida, se
  restablece desde Supabase → Authentication → Users.
- Los planes gratuitos de Supabase y Netlify tienen límites y pueden pausar
  proyectos inactivos; revisen su estado de vez en cuando y **exporten respaldos
  JSON** (Configuración → Exportar datos). La nube no sustituye al respaldo.
- Para eliminar la nube: borra el proyecto en Supabase y/o quita el archivo
  `cloud-config.json`; la app vuelve a modo local.

## Qué hace exactamente la sincronización

Diseño revisado con las IAs (ver `docs/consulta-ias-nube-2026-12-28.md`):

- **Escritura condicional por versión (RPC `guardar_clara_doc`):** la app
  descarga `{data, version}` y solo guarda si la versión remota sigue siendo la
  misma (`UPDATE ... WHERE id = 'pareja' AND version = esperada`). Si otro
  teléfono guardó antes, la RPC devuelve `ok: false` con el documento actual; la
  app vuelve a fusionar y reintenta (hasta 3 veces). Nunca hay upsert ciego.
- **Merge de tres vías** usando como base la última copia sincronizada
  (`clara:nube:base` en `localStorage`):
  - Si solo un teléfono cambió un registro, gana ese cambio.
  - Si ambos cambiaron registros distintos, se conservan los dos.
  - Si ambos editaron **el mismo registro**, no se pierde ninguno: uno queda con
    su id original y el otro se guarda como copia con id
    `<id>-conflicto-<huella>` y `conflicto: true`; la app avisa
    («Se detectó una edición simultánea y se conservaron ambas versiones»).
    El ganador se decide de forma determinista, así que los dos teléfonos
    convergen al mismo resultado.
  - Edición contra borrado simultáneos: se conserva la edición marcada con
    `conflicto: true`.
  - Borrados: viajan en `eliminados[]` (tombstones persistentes; no se purgan
    solos) y ganan si son posteriores al registro.
  - Los movimientos de fondos (`fondoMovimientos[]`: abonos y retiros) se
    fusionan con las mismas reglas; su tombstone es `tipo: 'fondoMovimiento'`.
    Cada abono nuevo lleva su egreso vinculado en la categoría del fondo
    (`egresoId` / `fondoMovimientoId`) y cada retiro su ingreso en «Retiro de
    fondos»; esos egresos/ingresos vinculados no se suman dos veces al fondo ni
    al Plan. El saldo no se guarda: se recalcula como saldo inicial + egresos
    manuales de la categoría + abonos − retiros.
  - Presupuestos, configuración y plan: gana la marca de tiempo más reciente.
  - Reemplazo total (`reemplazadoEn`): solo ocurre si alguien usa «Importar →
    Reemplazar todo»; el documento con el reemplazo más reciente gana completo.
  - Las comparaciones usan una forma canónica con las llaves ordenadas
    (`jsonCanonico`), porque Postgres `jsonb` no conserva el orden de las
    llaves; así dos documentos equivalentes no se tratan como distintos ni se
    duplican copias de conflicto.
- **Dispositivo nuevo:** si el local está vacío y la nube tiene datos, la app
  **no adopta nada sola**: muestra «Usar los datos de la nube» / «Ahora no» en
  Cuenta y sincronización.
- **Ediciones durante una sincronización:** se toma una foto del documento
  local al empezar; si la persona captura algo mientras la red responde, al
  terminar se fusiona contra esa foto (no se pisa) y se programa otra pasada
  para subirlo.
- **Sesión:** refresh automático; si el servidor responde 401/403 se pausa la
  sincronización automática y se pide volver a iniciar sesión **sin borrar los
  datos locales**. Los errores de red o JSON inválido tampoco tocan lo local.
- **Sin conexión:** se guarda local y se reintenta al volver internet, al
  enfocar la app, al cambiar de pestaña y cada 25 s (un solo proceso a la vez).
- **Caché:** el Service Worker no cachea `cloud-config.json`, ni `/auth/v1/`, ni
  `/rest/v1/` (son de otro origen); el HTML lleva CSP para reducir XSS.

### Antes de invitar a la pareja (semáforo verde)

- [ ] RLS probado con un usuario autenticado que **no** esté en
      `clara_miembros`: debe ver 0 filas y recibir error al guardar.
- [ ] Prueba de dos teléfonos: cada uno agrega un gasto distinto sin internet y
      al reconectar aparecen ambos.
- [ ] Prueba de edición simultánea del mismo gasto: aparecen las dos versiones
      (una marcada como conflicto) y no se pierde ninguna.
- [ ] Respaldo: exportar JSON en un teléfono, borrar datos del navegador,
      importarlo y confirmar que los totales son idénticos.
- [ ] Sesión: dejar la app más de 1 hora y comprobar que el refresh funciona.
- [ ] El modo avión permite registrar y al volver internet se sincroniza.

### Rollback

Si hay pérdida o duplicación silenciosa de movimientos o más de 2 fallos de
sesión/conflicto en 48 h que obliguen a intervenir: vacía `url`/`anonKey` en
`cloud-config.json` (o borra el archivo) y vuelve a desplegar. La app queda en
modo local con los datos que ya tenía cada teléfono; exporta respaldos JSON de
ambos antes de cualquier reparación.

## Solución de problemas

| Síntoma | Causa probable / solución |
|---|---|
| “Correo o contraseña incorrectos” | Revisa la contraseña; restablécela en Supabase → Authentication → Users. |
| “No se pudo leer la nube” (403/401) | La cuenta no está en `clara_miembros`, o las políticas RLS no se ejecutaron. Vuelve al paso 2. |
| No aparece “Cuenta y sincronización” en Ajustes | Estás en modo ejemplo o no se cargó `app.js` nuevo; recarga con Ctrl+F5. |
| “La nube no está configurada” | `cloud-config.json` está vacío o tiene los textos `TU-PROYECTO` / `TU-ANON-KEY`; pégalo y vuelve a desplegar. |
| Cambios no aparecen en el otro teléfono | Pulsa “Sincronizar ahora” en ambos; revisa que los dos usen la misma URL de Netlify. |
| Un borrado “revive” | Actualiza ambos teléfonos a la v2.1+ (tombstones); si pasa, sincroniza primero el que borró. |

## Costos

- Netlify: plan gratuito suficiente (sitio estático).
- Supabase: plan gratuito suficiente para dos personas (1 documento JSON
  pequeño, 2 usuarios).
