# HANDOFF — Clara

**Para continuar desde otra computadora o con otra IA.**
Última actualización: 2026-11-27.

## Estado en una línea

Clara **1.5.1** está lista para publicarse y probarse con dueños reales.
El desarrollo de funciones se detuvo a propósito hasta tener evidencia del piloto.

| Dato | Valor |
|---|---|
| Repo | <https://github.com/DanielCB096/clara> |
| Versión | 1.5.1 |
| Tag | `v1.5.1` |
| Pruebas | 91 verdes |
| CI | verde en GitHub Actions |
| Hosting | **pendiente** (ver `docs/despliegue.md`) |
| Piloto | **pendiente**, 3–5 dueños |

## Primeros 10 minutos en otra PC

```bash
git clone https://github.com/DanielCB096/clara.git
cd clara
npm test
npm run check
npm start
```

Abre <http://localhost:4173>. Para probar el service worker en local:
<http://localhost:4173/?sw=1>. Sin ese parámetro no se registra en `localhost`,
para no servir versiones viejas mientras se edita.

Requisitos: Node.js 18 o posterior. No hay dependencias que instalar.

## Qué está implementado

- Ingresos, egresos, presupuestos, pendientes y reglas recurrentes.
- Captura rápida: botón **+**, monto primero, 4 categorías por uso, repetir último.
- Cierre semanal: entró, salió, queda libre, comparación y presupuestos al 80 %.
- Datos protegidos: doble clave, copia antes de migrar, rechazo de versiones futuras,
  pantalla de recuperación.
- Respaldo con huella SHA-256, “probar respaldo”, Web Share o descarga, última copia.
- Modo ejemplo efímero.
- Offline con service worker, precache atómico y aviso de actualización.
- Modo claro/oscuro, accesibilidad base, español.

## Lo siguiente, en orden

1. **Publicar en HTTPS.** Sigue `docs/despliegue.md` (Cloudflare Pages o Netlify).
2. **Probar en teléfonos reales** con `docs/piloto/checklist-tecnico.md`:
   Android Chrome e iPhone Safari, modo avión, respaldo, actualización.
3. **Reclutar 3–5 dueños** y usar `docs/piloto/instalacion.md` y
   `docs/piloto/guion-llamadas.md`; registrar en `docs/piloto/seguimiento.csv`.
4. **No agregar funciones** durante los 14 días.
5. **Decidir con los criterios de cancelación** de `docs/piloto-clara.md`.

## Qué NO tocar

- Esquema de datos y formato de respaldo.
- Cálculo de “te queda libre” y definición de la semana.
- Estrategia del service worker/caché, salvo fallo comprobado.
- Categorías editables, nube, multi-dispositivo, reportes o CFDI.
- Funciones pedidas por una sola persona.

Solo se corrigen pérdidas de datos, números incorrectos o bloqueos de captura.

## Mapa del código

| Archivo | Responsabilidad |
|---|---|
| `core.js` | Lógica pura: dinero, fechas, presupuestos, recurrentes, cierre semanal, respaldos, demo |
| `storage.js` | Lectura/escritura verificada, snapshot, restauración |
| `app.js` | Estado, DOM, eventos, captura rápida, exportación, service worker |
| `index.html` | Interfaz y diálogos |
| `styles.css` | Diseño móvil primero, temas |
| `sw.js` | Caché offline y actualización |
| `tests/` | 91 pruebas con `node:test` |
| `scripts/benchmark-storage.mjs` | Benchmark de 1/5/10/20 años |

## Decisiones clave

- `DECISIONES.md`: historial completo (24 decisiones).
- `docs/roadmap-1.2.md`: las 6 mejoras y su criterio de éxito.
- `docs/piloto-clara.md`: veredicto de las IAs, plan, métricas y cancelación.
- `docs/service-worker.md`: por qué no hay hash de assets ni `skipWaiting` automático.
- `docs/benchmark-almacenamiento.md`: 10 años = 48 % de 5 MB; no se migra a IndexedDB.
- `docs/comercial` no aplica: Clara es producto independiente del catálogo.

## Publicar una versión nueva

1. Subir `version` en `package.json`.
2. Cambiar `CACHE_NAME` en `sw.js` (`clara-shell-vN`).
3. `npm test && npm run check`.
4. Commit, `git tag -a vX.Y.Z`, push y push de tags.
5. El hosting despliega; los usuarios ven el aviso y actualizan.

## Límites conocidos

- Sin sincronización entre dispositivos; un teléfono a la vez.
- iOS puede purgar el almacenamiento de una PWA sin uso.
- El respaldo externo es la única recuperación si se pierde el teléfono.
- Sin backend, cuentas, CFDI ni analítica.
- En `localhost` el SW requiere `?sw=1`.

## Dónde está el contexto de negocio

- `C:\opentelemety\SistemaMaestro\docs\03-producto\clara-finanzas.md`
- `C:\opentelemety\SistemaMaestro\docs\09-pendientes\clara-handoff.md`
- `C:\opentelemety\SistemaMaestro\docs\07-decisiones\ADR-017-clara-independiente.md`
