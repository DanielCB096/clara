# Consulta a las IAs — Cuentas, nube y siguiente iteración de Clara

**Fecha:** 2026-12-28
**Tema:** cómo integrar de la mejor manera cuentas por persona + datos compartidos en la nube (Netlify + Supabase) y el siguiente «Abonar / Retirar» en fondos.
**Contexto enviado:** Clara 2.1.0 (PWA vanilla JS, offline-first, localStorage, sin build), arquitectura propuesta de Supabase Auth + Postgres con un documento JSONB por pareja, RLS por lista de miembros, RLS/SQL, sincronización por polling con fusión por registro/tombstones/reemplazo, tokens en localStorage, `cloud-config.json` público; fondos vinculados a categoría; siguiente iteración con abonos/retiros directos.

**Modelos usados (navegador, dos rondas):**
- **ChatGPT** — arquitecto de producto y UX para apps de consumo.
- **Gemini** — ingeniero DevOps/SRE especialista en Supabase y Netlify.
- **Claude** — no pudo responder: agotó su límite gratuito de mensajes antes de terminar la revisión (aviso: «se restablece a las 4:00 p.m.»). **Se sustituyó por Duck.ai (modelo mostrado: GPT-6 Luna)** con el rol de arquitecto de software y seguridad (abogado del diablo). Se documenta la sustitución; no se atribuye a Claude ninguna opinión.
- Se siguió la indicación del usuario de enviar contexto más extenso que el mínimo de la skill (ronda 2 con resumen detallado de ~650 palabras y contexto técnico completo).

## Ronda 1 — posiciones independientes

### ChatGPT (producto/UX)
- Mantener Supabase Auth + Postgres + un documento JSON por pareja; no migrar a Firebase, tablas normalizadas, Realtime ni servidor propio.
- **No publicar la sincronización tal cual:** el merge por `actualizadoEn` y el reemplazo total son los riesgos principales de pérdida silenciosa.
- Añadir **versión del documento + escritura condicional** vía RPC SQL con revisión esperada; si no coincide → conflicto, descargar, fusionar y reintentar. Si ambos editaron el mismo registro, no elegir en silencio.
- Tombstones persistentes; no confiar solo en relojes locales; bloqueo de sincronización; errores HTTP/JSON nunca borran datos; confirmación explícita antes de adoptar nube en dispositivo vacío.
- Seguridad: RLS + grants + `security definer` con `search_path` fijo; sin autoalta; XSS: escapar todo dato antes de `innerHTML` y CSP; nunca `service_role`; tokens en localStorage es riesgo residual aceptable si se minimiza y limpia la sesión. No hacer cifrado casero, MFA obligatorio ni proxy.
- UX: estado visible (sincronizado hace X / sin conexión / conflicto), botón sincronizar, logout que no borra local sin preguntar, indicador discreto.
- **Fondos:** abonar/retirar como movimiento propio del fondo (ID, tipo, importe, fecha, persona); saldo = inicial + abonos − retiros + egresos vinculados; no duplicar saldo; no requiere rehacer la nube.
- Plan de lanzamiento en 3 fases; no publicar sin prueba de restauración.

### Gemini (DevOps/SRE)
- Arquitectura aprobada con ajustes; no reescribir a Firebase/PocketBase/tablas normalizadas.
- **Obligatorio:** `version bigint` en `clara_doc` + RPC `guardar_clara_doc` (UPDATE condicional por versión en una transacción, `security invoker`, RLS; devuelve ok/falso + versión y datos actuales).
- Locks en cliente: mutex `syncInFlight`, single-flight para refresh; si 401 pausar sync automático y pedir re-login sin borrar localStorage.
- Tombstones 30-60 días; no resucitar con relojes desfasados; snapshot local antes de reemplazo; sanitizar todo; SW sin cachear `/auth/v1/` ni `/rest/v1/`; `Cache-Control: no-store`.
- Probar RLS con usuario no miembro (0 filas/error), offline→online, token tras >1 h, logs Auth/Postgres.
- Publicar desde `plan-2027` o fusionar a `main` tras smoke test; `cloud-config.json` es público (la protección es RLS).
- Abonar/retirar como registros inmutables con id dentro del JSON.
- Métricas/rollback: pérdida o duplicación no resuelta; fallos auth >5% en 48 h; JSON >1.5 MB primera semana; latencia >5 s; abandono por fricción → quitar `cloud-config.json` y volver a modo local.

### Duck.ai — GPT-6 Luna (seguridad; sustituto de Claude)
- Riesgos críticos: (1) fusión concurrente con pérdida silenciosa (el último upsert pisa al otro; los relojes locales no son base confiable), (2) XSS en notas sin escapar que robaría tokens y datos, (3) borrados que reaparecen, (4) confusión datos locales vs nube (adoptar automáticamente por «local vacío»), (5) cuenta sin recuperación de contraseña y tokens en localStorage.
- Correcciones imprescindibles: escapar todas las inserciones de datos del usuario en el DOM (no solo las nuevas); RPC condicional atómico y, si hay conflicto, re-descargar y fusionar; tombstones con id/orden lógico conservados; confirmación visible antes de adoptar/reemplazar/fusionar; revisar grants/RLS y probar con usuario ajeno; función `security definer` con `search_path = ''` y permisos mínimos; nunca clave de servicio.
- Tokens en localStorage: concesión común en SPA estática; aceptable **solo después** de corregir XSS; si se quiere más seguridad haría falta backend con cookies HttpOnly (sobreingeniería para este caso).
- Abonar/retirar: movimientos inmutables, calcular saldo; sin saldo duplicado.
- Veredicto: **NO-GO hasta corregir XSS y proteger escrituras concurrentes**; después publicar solo con pruebas de RLS, recuperación/exportación y conflictos. Descartar Realtime, CRDT, bloqueos complejos, backend propio.

## Ronda 2 — convergencia (ChatGPT + Gemini; resumen neutral enviado a ambos)

### ChatGPT
- **Mantener** Supabase + JSONB + sync offline-first; añadir control de concurrencia transaccional; piloto cerrado.
- **RPC obligatoria:** `public.clara_guardar(p_expected_version bigint, p_data jsonb)`; usar `auth.uid()` del token (nunca un UUID del cliente); actualizar solo si `version = p_expected_version`; incrementar versión; `security invoker`, `search_path` fijo, permisos solo a `authenticated`; si no actualiza, devolver conflicto y versión actual.
- **Merge de tres vías** (última copia sincronizada, local y remoto) para que los relojes desfasados no decidan quién gana.
- **Conflictos explícitos:** si ambos editaron el mismo registro, conservar ambos (p. ej. `conflictos[]` o copia marcada) y mostrar «Conservar versión de este teléfono / del otro / revisar»; nunca sobrescribir en silencio ni contar dos veces. Uno edita y otro borra → conflicto explícito.
- **8 obligatorias antes de publicar:** (1) RPC condicional, (2) merge de tres vías, (3) conflictos explícitos, (4) tombstones persistentes sin purga automática en el piloto, (5) lock de sync y single-flight de refresh, (6) errores HTTP/401/JSON inválido nunca borran datos, (7) RLS probado con miembro y no miembro + grants, (8) backup JSON y restauración probada + SW sin Auth/REST con `no-store`.
- Pueden esperar: Realtime, MFA obligatorio, cifrado adicional, tablas normalizadas, panel admin, auditoría, compactación de tombstones.
- **Fondos (v2.2):** colección `fondoMovimientos[]` con `{id, fondoId, tipo: abono|retiro, importe centavos positivo, fecha, persona, concepto, creadoEn, actualizadoEn}`; inmutables (corregir = anular y crear otro); `Saldo = saldoInicial + aportaciones (egresos vinculados) + abonos − retiros`; **un abono directo no genera egreso presupuestario** para no contar dos veces. Se sincroniza como cualquier registro; no requiere cambiar la RPC.
- **UX:** estado siempre visible (Sincronizado / Pendiente / Sin conexión / Conflicto); offline transparente; logout pregunta si conservar o eliminar datos locales; fondos con botones Abonar/Retirar, historial y saldo; nunca obligar a registrar movimientos ficticios.
- **Semáforo:** verde obligatorio en RLS, sync concurrente, backup/restauración, offline→online, login/refresh. Rollback: desactivar sync automática y volver a modo local; exportar datos de ambos antes de recuperar; no reemplazar el documento remoto automáticamente.
- **No añadir abonos/retiros antes del piloto:** primero demostrar que dos personas confían sus finanzas a Clara sin perder información.

### Gemini
- Se queda: PWA en Netlify, Supabase Auth+Postgres, `cloud-config.json` público, polling 25 s sin Realtime, documento único, modo local intacto.
- RPC condicional obligatoria; propone `guardar_clara_doc(p_id, p_expected_version, p_data)` con `security invoker` que devuelve `ok, version, data, actualizadoEn`; si no coincide → `ok=false` con datos actuales, el cliente re-descarga, fusiona y reintenta (máx. 3).
- Locks (mutex + single-flight refresh), errores no tocan localStorage ni nube, primer arranque con confirmación explícita («Usar datos de la pareja» vs «Subir los de este teléfono» con respaldo previo).
- Reemplazo total solo con confirmación modal + respaldo automático; tombstones 60 días; sanitizar todo + CSP; SW sin `/auth/v1/` ni `/rest/v1/`; `no-store`.
- **Protocolo de conflicto:** con baseVersion, si ambos modificaron el mismo id, conservar remoto con id original y duplicar el local con id `<id>_conflicto_<ts>` marcado `conflicto: true`, banner «Se detectó una edición simultánea; se conservaron ambos para que elijas cuál dejar». Edición vs borrado: conservar la edición si hay conflicto de versión.
- **Fondos:** `movimientosFondos[]` con `{id, fondoId, tipo, monto, fecha, persona, nota, actualizadoEn}`; saldo calculado en memoria (nunca guardar saldo como verdad); misma fusión por id/tombstones. «Abonar/Retirar» en dos toques desde la tarjeta.
- **UX:** un solo indicador de estado + botón Sincronizar ahora; primera sesión con dos botones grandes; cerrar sesión no borra sin preguntar; preseleccionar persona según cuenta (Él/Ella) en capturas; abonar/retirar en modal mínimo.
- **Semáforo:** RLS con tercer usuario (0 filas/error), conflicto en dos navegadores/offline→online sin pérdida ni duplicación silenciosa, respaldo exportar/borrar/importar con totales idénticos, sesión >65 min con refresh. Rollback: quitar `cloud-config.json` (modo local) ante desaparición/duplicación silenciosa o >2 fallos de sesión/conflicto en 48 h.

### Duck.ai (ronda única; no participó en la ronda 2)
- Veredicto NO-GO antes de corregir XSS y escrituras condicionales; después publicar con pruebas de RLS, restauración y conflictos.

## Acuerdos
1. **Mantener la arquitectura** Supabase Auth + Postgres (documento JSONB) + RLS + Netlify estático; sin Realtime, sin backend propio, sin migrar de proveedor.
2. **RPC condicional obligatoria** con columna `version` y `UPDATE ... WHERE version = esperada` atómico; la app nunca hace upsert ciego.
3. **Merge de tres vías** con la última copia sincronizada como base; conflictos explícitos conservando ambas versiones (marcadas) y con aviso; edición vs borrado conserva la edición.
4. **Tombstones persistentes** (sin purga automática en el piloto).
5. **Escapes HTML en todo dato de usuario** + CSP restrictiva; SW sin cachear Auth/REST y `Cache-Control: no-store`; nunca `service_role`.
6. **Errores y sesión:** HTTP/JSON inválido no borra datos; 401 pide re-login sin borrar local; lock de sync y single-flight de refresh; logout no borra local sin preguntar.
7. **Dispositivo vacío:** confirmación explícita antes de adoptar la nube; no adoptar por heurística silenciosa; respaldo/snapshot antes de reemplazo total.
8. **Fondos (siguiente iteración):** movimientos inmutables `fondoMovimientos[]`; saldo = inicial + egresos vinculados + abonos − retiros; un abono directo NO genera egreso presupuestario; se sincroniza con el mismo motor.
9. **Primero el piloto:** no añadir abonos/retiros antes de validar sync, RLS y restauración; el piloto es solo la pareja en dos teléfonos.
10. **Rollback:** quitar `cloud-config.json` devuelve la app a modo local sin perder datos ya guardados en cada teléfono.

## Decisiones aplicadas al código en esta iteración (v2.1.0, esquema v3)
- `cloud.js`: `descargarDocumentoNube` devuelve `version`; `guardarDocumentoNube` usa la RPC `guardar_clara_doc` con `p_expected_version` y devuelve `ok/version/documento`.
- `supabase/schema.sql`: columna `version`, RPC `guardar_clara_doc` (`security invoker`, `search_path = public`, `raise` si no es miembro, `revoke` a public, `grant` a authenticated).
- `core.js`: `fusionarDocumentos3(local, remoto, base)` con conflictos deterministas:
  - ambos editan el mismo registro → gana uno por sello/JSON canónico y el otro se guarda como `<id>-conflicto-<huella>` con `conflicto: true`;
  - edición vs borrado → se conserva la edición con `conflicto: true` y no se filtra por el tombstone.
- `app.js`: sincronización con `nubeBase` + `nubeVersion` persistidos en `localStorage` (`clara:nube:base`), reintentos (3) ante conflicto de versión, lock con cola (`nubePendienteSync`), pausa automática ante 401/403, decisión explícita de adopción (`requiere-decision`) con botón «Usar los datos de la nube», estado «sesión expirada» sin borrar local.
- XSS: se escaparon notas, títulos, nombres de categoría, reglas, fondos, medidas, viaje y opciones de `<select>` en las vistas existentes y nuevas.
- `netlify.toml` y `_headers`: CSP (`script-src 'self'`, `connect-src 'self' https://*.supabase.co`, `frame-ancestors 'none'`), `X-Frame-Options: DENY`, `Permissions-Policy`, `cloud-config.json` sin caché; SW `v13` excluye `cloud-config.json`, Auth y REST.
- Pruebas nuevas: `fusionarDocumentos3` (colaboración, conflicto mismo registro con convergencia, edición vs borrado, borrado simple, sin base), RPC condicional (ok/conflicto) y descarga con versión. Total **130 pruebas verdes**.

## Pendiente para la siguiente iteración (v2.2.0)
- **Fondos «Abonar / Retirar»**: `fondoMovimientos[]` (id, fondoId, tipo abono/retiro, monto centavos, fecha, persona, nota, creadoEn, actualizadoEn); UI modal mínimo en tarjeta de fondo; saldo calculado; integrar al Plan 2027 (el ahorro del mes debe contar aportaciones al fondo sin duplicar egresos); tests de saldo y fusión; no romper la nube.
- Preseleccionar persona según la cuenta iniciada (mapeo correo → Él/Ella).
- Compactación de tombstones solo cuando ambos dispositivos hayan confirmado versiones posteriores.
- Recuperación de contraseña documentada (manual en Supabase).
- Pruebas end-to-end con Supabase real cuando el usuario cree el proyecto y las dos cuentas.
- **No hacer todavía:** Realtime, MFA obligatorio, cifrado casero, backend propio, panel admin.

## Nota de verificación
Las respuestas de los modelos son opinión, no evidencia. Los límites de los planes gratuitos de Supabase/Netlify cambian; verificarlos antes de publicar (los modelos los mencionaron sin cifras verificadas). La RPC y las políticas RLS deben probarse en el proyecto real con un usuario miembro y uno ajeno antes de invitar a la pareja.
