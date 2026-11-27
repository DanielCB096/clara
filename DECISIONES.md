# Anexo de Decisiones Técnicas — Clara

> Complemento de SPEC.md. Fecha: 2026-11-18
>
> **Regla de precedencia:** Si algo de este anexo contradice a SPEC.md, este anexo manda. Todo lo que no se mencione aquí se resuelve según SPEC.md. Si encuentras una ambigüedad que no esté cubierta, elige la opción más simple y documéntala en el README, no inventes funcionalidades nuevas.

---

## 1. Dependencias

- **"Cero dependencias"** aplica al runtime y al desarrollo: no se instala nada con npm. `package.json` solo contiene scripts (`start`, `test`) y no tiene `dependencies` ni `devDependencies`.
- Node.js se usa únicamente con módulos nativos: `node:http`, `node:fs`, `node:path`, `node:test`, `node:assert`.
- La app en el navegador no carga nada externo: sin CDNs, sin fuentes remotas, sin analítica.

---

## 2. Idioma y formato

- Toda la interfaz está en **español**. El código (nombres de funciones y variables) puede ir en español o inglés, pero de forma consistente: usar español para campos de datos (`monto`, `fecha`, `categoriaId`) y nombres de funciones en inglés o español, pero uno solo.
- Los montos se muestran con `Intl.NumberFormat` usando la moneda configurada y el locale `es-MX` por defecto (ejemplo: `$3,000.00`).
- Las fechas se muestran al usuario en formato legible local (ejemplo: `"18 nov 2026"`), pero se almacenan como `YYYY-MM-DD`.

---

## 3. Modelo de datos

Una sola llave en `localStorage`: `clara:datos`. Contenido:

```json
{
  "version": 1,
  "configuracion": { "moneda": "MXN", "tema": "auto", "locale": "es-MX" },
  "categoriasIngresos": [
    { "id": "cat-ing-trabajo", "nombre": "Trabajo", "color": "#2e7d32", "sistema": false }
  ],
  "categoriasEgresos": [
    { "id": "cat-egr-otros", "nombre": "Otros", "color": "#757575", "sistema": true }
  ],
  "presupuestos": { "cat-egr-alimentacion": 500000 },
  "ingresos": [
    {
      "id": "uuid",
      "monto": 300000,
      "fecha": "2026-11-01",
      "categoriaId": "cat-ing-trabajo",
      "nota": "Sueldo noviembre",
      "reglaId": null,
      "autoGenerado": false,
      "creadoEn": "2026-11-01T09:00:00.000Z",
      "actualizadoEn": "2026-11-01T09:00:00.000Z"
    }
  ],
  "egresos": [
    {
      "id": "uuid",
      "monto": 85050,
      "fecha": "2026-11-03",
      "categoriaId": "cat-egr-alimentacion",
      "nota": "Supermercado",
      "creadoEn": "...",
      "actualizadoEn": "..."
    }
  ],
  "pendientes": [
    {
      "id": "uuid",
      "titulo": "Pagar predial",
      "fechaLimite": "2026-12-10",
      "estado": "pendiente",
      "nota": "",
      "creadoEn": "...",
      "actualizadoEn": "..."
    }
  ],
  "reglasRecurrentes": [
    {
      "id": "uuid",
      "monto": 300000,
      "categoriaId": "cat-ing-trabajo",
      "nota": "Sueldo",
      "frecuencia": "mensual",
      "fechaInicio": "2026-11-01",
      "activa": true,
      "omitidas": [],
      "creadoEn": "...",
      "actualizadoEn": "..."
    }
  ]
}
```

**Reglas del modelo:**

- Todo registro tiene `id` generado con `crypto.randomUUID()`, más `creadoEn` y `actualizadoEn` (ISO con hora, UTC).
- Las categorías referencian por `id`, nunca por nombre. Los IDs de categorías predeterminadas son fijos y legibles (`cat-egr-alimentacion`, etc.) para que los backups sean estables.
- La lista `recurrentes` de SPEC.md se renombra a `reglasRecurrentes`.
- Los presupuestos son un mapa `categoriaId → monto en centavos`.
- `version` es el número de esquema. Debe existir una función `migrar(datos)` que lleve datos de versiones anteriores a la actual. En la versión 1 solo valida y completa campos faltantes.

---

## 4. Dinero

- Todos los montos se almacenan como **enteros en centavos** ($850.50 → 85050). Nunca flotantes.
- Conversión solo en los bordes: `aCentavos(texto)` al leer el formulario y `formatearMonto(centavos)` al mostrar.
- `aCentavos` debe aceptar `"850.5"`, `"850,50"` y `"1,250.75"`; redondear con `Math.round`; rechazar vacío, texto, cero y negativos.
- Máximo permitido por monto: `999,999,999.99` (para evitar desbordes y entradas absurdas).
- Los porcentajes de presupuesto se calculan con enteros y se redondean hacia abajo para mostrar (99.9% se muestra como 99%, no como 100%).

---

## 5. Fechas (zona horaria)

- **Prohibido** usar `toISOString()` para obtener fechas de calendario: devuelve UTC y en la noche da el día equivocado. Usar siempre la fecha local del dispositivo.
- `core.js` expone helpers puros: `hoyLocal(ahora = new Date())` que devuelve `YYYY-MM-DD`, `mesDe(fecha)` que devuelve `YYYY-MM`, `sumarDias`, `ultimoDiaDelMes`, `compararFechas` (comparación de strings ISO).
- Toda función que dependa de "hoy" recibe la fecha como parámetro para poder probarla.
- Los timestamps `creadoEn` y `actualizadoEn` sí pueden usar `toISOString()`, porque son momentos, no fechas de calendario.

---

## 6. Ingresos recurrentes (reglas y auto-registro)

### 6.1 Regla vs. movimiento

- Una regla recurrente (`reglasRecurrentes`) es una plantilla. Puede tener `fechaInicio` futura.
- Un ingreso es un movimiento ya ocurrido. Nunca puede tener fecha futura.
- Cuando el usuario captura un ingreso con frecuencia distinta de `único`: se crea la regla y, si `fecha <= hoy`, también el primer ingreso, ligado con `reglaId`. Si `fecha > hoy`, solo se crea la regla (y el ingreso se registrará cuando llegue la fecha).
- La validación "no futuro" aplica al ingreso, no a la regla.

### 6.2 Cálculo de fechas de ocurrencia

- **semanal:** cada 7 días desde `fechaInicio`.
- **quincenal:** los días 15 y último día de cada mes (quincena mexicana), a partir de `fechaInicio`. (Si prefieres "cada 14 días", cambia esta línea y nada más.)
- **mensual:** el mismo día del mes que `fechaInicio`. Si el mes no tiene ese día (ejemplo: 31 en febrero), se usa el último día de ese mes. El día de referencia sigue siendo el original (31), no se "arrastra" al 28.

### 6.3 Auto-registro al abrir la app

- Al iniciar, se ejecuta `generarRecurrentesPendientes(datos, hoy)`: para cada regla activa, calcula todas las ocurrencias desde `fechaInicio` hasta hoy (inclusive) y crea las que falten.
- Se registran todas las atrasadas, no solo la del mes actual (si la app no se abrió en 3 meses, se crean 3 ingresos, cada uno con su fecha real).
- **Idempotencia:** cada ingreso autogenerado tiene `autoGenerado: true`, `reglaId` y se identifica de forma única por el par `(reglaId, fecha)`. Nunca se crea un duplicado, aunque la función corra varias veces.
- Las ocurrencias listadas en `regla.omitidas` (fechas `YYYY-MM-DD`) no se generan.
- Tras generar, mostrar un aviso discreto: `"Se registraron N ingresos recurrentes"`.

### 6.4 Revertir, editar y desactivar

- **Revertir un auto-registro:** elimina ese ingreso y agrega su fecha a `regla.omitidas`, para que no se vuelva a crear.
- **Desactivar una regla:** `activa: false`. Deja de generar, pero los ingresos ya creados se conservan.
- **Editar una regla:** solo afecta ocurrencias futuras; los ingresos ya registrados no cambian.
- **Eliminar una regla:** no borra ingresos ya registrados (solo se desvincula `reglaId` o se deja como histórico).
- Debe existir una pantalla "Reglas recurrentes" (dentro de Configuración) con lista, estado, activar/desactivar y ver historial de auto-registros.

### 6.5 Panel "Próximos 7 días"

- Se calcula al vuelo a partir de las reglas activas (`proximasOcurrencias(reglas, hoy, 7)`); no se guarda nada.

---

## 7. Categorías

- Cada categoría: `id`, `nombre`, `color` (hex) y `sistema` (booleano).
- La categoría **"Otros"** (de ingresos y de egresos) es `sistema: true`: no se puede eliminar, pero sí renombrar y cambiar de color.
- No se permiten dos categorías con el mismo nombre (sin distinguir mayúsculas) dentro del mismo tipo.
- **Eliminar una categoría con movimientos:** se muestra confirmación indicando cuántos movimientos tiene; al aceptar, todos se reasignan a "Otros" y se elimina su presupuesto. Las reglas recurrentes que la usen también pasan a "Otros".
- Renombrar una categoría no rompe nada, porque todo referencia por `id`.

---

## 8. Presupuestos

- El presupuesto es un **límite fijo por categoría de egreso** que aplica igual a todos los meses. No se define mes por mes ni se acumulan saldos.
- Sin presupuesto definido: la categoría se muestra con su gasto, sin barra de progreso.
- **Umbrales** (sobre el porcentaje real, antes de redondear para mostrar): verde `< 75`, amarillo `>= 75 y < 90`, naranja `>= 90 y < 100`, rojo `>= 100`.
- **Accesibilidad de las alertas:** el color nunca es el único indicador. Cada nivel lleva también texto o ícono ("Normal", "Cerca del límite", "Muy cerca", "Excedido por $X").
- Al superar 100%, mostrar el monto excedido y el "restante" en negativo con texto claro.

---

## 9. Balance y la categoría "Ahorro"

- **Decisión:** "Ahorro" se trata como un egreso más (reduce el balance del mes). Se mantiene así por simplicidad, y se documenta en el README. No hay lógica especial para ahorro en la versión 1.

---

## 10. Moneda

- La moneda es **solo de visualización**: cambiarla no convierte ni modifica ningún valor almacenado (3,000 siguen siendo 3,000, solo cambia el símbolo/formato). Mostrar un aviso al cambiarla: `"Esto no convierte tus montos"`.
- Lista inicial de monedas: MXN, USD, EUR, COP, ARS, CLP, PEN. Recordar que CLP y similares no usan decimales: `Intl.NumberFormat` ya lo resuelve al mostrar, pero internamente se sigue guardando en centavos.

---

## 11. Persistencia y manejo de errores

- Módulo único de almacenamiento (en `app.js`, aislado de la lógica) con `cargar()` y `guardar(datos)`. Ninguna otra parte toca `localStorage` directamente.
- Todo acceso a `localStorage` va en `try/catch`.
- `QuotaExceededError` o almacenamiento no disponible (modo privado): mostrar aviso visible `"No se pudo guardar. Exporta un respaldo"` y no perder los datos en memoria.
- JSON corrupto al cargar: no sobrescribir. Copiar el contenido crudo a `clara:datos:corrupto`, avisar al usuario, ofrecer exportar esa copia y recién entonces arrancar con datos vacíos.
- Guardar después de cada operación de escritura (no en lotes diferidos).
- Primer uso (no hay datos): crear estructura con categorías predeterminadas y pedir moneda.

---

## 12. Exportar e importar

- **Exportar:** archivo `clara-respaldo-YYYY-MM-DD.json` con todo el objeto de datos (incluye `version`). Se descarga con `Blob + <a download>`.
- **Importar:** el archivo se valida antes de tocar nada: debe ser JSON, tener `version` numérica, arreglos en los campos esperados, montos enteros positivos, fechas con formato `YYYY-MM-DD`, y referencias de categoría existentes. Si falla, se muestra qué falló y no se modifica nada.
- Si `version` del archivo es menor, se pasa por `migrar()`. Si es mayor que la que soporta la app, se rechaza con mensaje claro.
- **Reemplazar todo:** pide confirmación explícita y, antes de aplicar, ofrece descargar un respaldo del estado actual.
- **Fusionar:** por `id`. Si el `id` no existe, se agrega. Si existe en ambos, gana el de `actualizadoEn` más reciente. Categorías se fusionan por `id`; presupuestos y configuración del estado actual se conservan salvo que falten. Al terminar, mostrar resumen: `"X agregados, Y actualizados, Z sin cambios"`.

---

## 13. PWA y Service Worker

- Caché con nombre versionado (`clara-shell-v1`). Al cambiar la versión, el `activate` borra cachés antiguos.
- Precachear en `install`: `index.html`, `app.js`, `core.js`, `styles.css`, `manifest.webmanifest`, `offline.html`, íconos.
- Estrategia: cache-first para el shell; para navegación sin red y sin caché, responder `offline.html`.
- Actualización: cuando haya un Service Worker nuevo esperando, mostrar un aviso `"Hay una versión nueva — Actualizar"`, que envía `skipWaiting` y recarga. No forzar recarga sin avisar.
- `manifest.webmanifest`: `name`, `short_name`, `start_url`, `display: standalone`, `theme_color`, `background_color`, íconos 192 y 512 (más maskable).
- Las rutas deben ser relativas (para que funcione también si se sirve desde un subdirectorio).

---

## 14. Accesibilidad y diseño

- Contraste mínimo WCAG AA en ambos temas.
- El color nunca es el único indicador de estado (ver sección 8). El balance negativo lleva signo `"−"` además de color rojo.
- Todos los controles son operables con teclado y con foco visible. Botones de solo ícono llevan `aria-label`.
- Formularios con `<label>` asociado a cada campo y mensajes de error asociados con `aria-describedby`.
- Tema: auto (sigue `prefers-color-scheme`), claro, oscuro. Respetar `prefers-reduced-motion`.
- Objetivos táctiles de al menos 44×44 px.

---

## 15. Estados vacíos y primer uso

- **Onboarding:** solo pide la moneda (con valor sugerido según el locale del navegador). Todo lo demás tiene valores por defecto.
- Cada lista vacía muestra un mensaje amable y un botón de acción (`"Aún no tienes ingresos este mes. Agrega el primero"`).
- Dashboard sin datos: balance en 0 y mensaje de bienvenida con atajos a Ingresos y Egresos.

---

## 16. Pendientes

- Los pendientes son una función independiente de las finanzas: no se vinculan a pagos ni a categorías en la versión 1. (Se elimina la frase "heredada de Clara original" de SPEC.md.)
- Aquí sí se permiten fechas límite futuras. Por defecto se ordenan por `fechaLimite` ascendente, con los vencidos primero y los sin fecha al final.

---

## 17. Pruebas mínimas (`tests/core.test.js`)

Usar `node:test`. Las funciones de `core.js` son puras y reciben "hoy" como parámetro. Casos obligatorios:

- `aCentavos` y `formatearMonto`: decimales, coma y punto, entradas inválidas, `0.1 + 0.2` sin error.
- `hoyLocal` con una fecha de las 23:30 hora local no cambia de día.
- Balance mensual: ingresos − egresos, con meses vacíos y con movimientos de otros meses ignorados.
- Filtro por mes y por categoría.
- Porcentaje de presupuesto y nivel de alerta en los límites exactos: 74, 75, 89, 90, 99, 100 y más de 100 por ciento; categoría sin presupuesto.
- Ocurrencias recurrentes: semanal, quincenal, mensual en día 31 (febrero normal y bisiesto), regla que inicia en el futuro.
- `generarRecurrentesPendientes`: genera atrasados de varios meses, es idempotente (correrla dos veces no duplica), respeta `omitidas` y reglas inactivas.
- Eliminar categoría con movimientos reasigna a "Otros".
- Ordenamiento de pendientes (vencidos primero, sin fecha al final).
- Validación y fusión de importación (conflicto por `actualizadoEn`).
- Validaciones: monto ≤ 0, fecha futura en ingreso/egreso, categoría vacía, título vacío.

---

## 18. Orden de construcción (por fases)

Construir en este orden y detenerse al final de cada fase para que el resultado se pueda revisar:

1. **Fase 1 — Núcleo:** `core.js` completo + `tests/core.test.js` pasando.
2. **Fase 2 — UI base:** `index.html`, `styles.css`, `app.js` con almacenamiento, onboarding, Ingresos y Egresos (alta, edición, borrado, filtros).
3. **Fase 3 — Dashboard y presupuestos:** balance, gastos por categoría con barras, navegación por mes, categorías y presupuestos.
4. **Fase 4 — Recurrentes y pendientes:** reglas, auto-registro, panel de próximos 7 días, módulo de pendientes.
5. **Fase 5 — PWA y datos:** Service Worker, manifest, offline, exportar/importar, tema, pulido de accesibilidad y README.

---

## 19. Criterios de aceptación

La app se considera terminada cuando:

- [ ] `npm test` (o `node --test`) pasa sin errores y sin instalar nada.
- [ ] `npm start` levanta el servidor y la app funciona en localhost.
- [ ] Sin conexión, la app abre y funciona con los datos guardados.
- [ ] Se puede instalar como PWA en el teléfono.
- [ ] Ningún monto muestra errores de decimales (`0.1 + 0.2`).
- [ ] A las 23:30 hora local, "hoy" sigue siendo el día correcto.
- [ ] Abrir la app dos veces seguidas no duplica ingresos recurrentes.
- [ ] Un respaldo exportado se puede importar (reemplazar y fusionar) sin pérdida.
- [ ] Un archivo de importación corrupto no daña los datos existentes.
- [ ] No hay ninguna petición de red a dominios externos.
- [ ] Todas las alertas de presupuesto se entienden sin ver colores.

---

## 20. Roadmap 1.2 acordado con tres IAs

- El detalle vive en [`docs/roadmap-1.2.md`](docs/roadmap-1.2.md).
- Orden: red de seguridad de datos, captura en 3 toques, respaldo verificable con Web Share, bienvenida con demo efímero y lenguaje cotidiano, cierre semanal, benchmark de almacenamiento.
- Fuera del ciclo: IndexedDB (solo medir), cifrado AES-GCM, flujo a 30 días, paywall y reportes avanzados.
- El demo de bienvenida vive solo en memoria; nunca se persiste ni se exporta.
- El checksum y la validación de respaldos son internos; la interfaz usa lenguaje llano.

---

## 21. Red de seguridad de datos y captura rápida (1.2.0)

- `storage.js` centraliza el acceso a `localStorage`: escribe en `clara:datos:next`, relee, valida y solo entonces promueve a `clara:datos`.
- Antes de cada migración se guarda `clara:snapshot` con metadatos (fecha, versión, registros). Si no se puede guardar, la migración no corre.
- Un documento ilegible o inválido se conserva en `clara:datos:corrupto`; uno de versión futura, en `clara:datos:futuro`. Nunca se sobrescribe en silencio.
- La pantalla de recuperación ofrece restaurar la copia interna, importar un respaldo o empezar de cero (con confirmación).
- La captura rápida usa un botón flotante, monto primero, cuatro categorías ordenadas por uso y “repetir” el último movimiento. La fecha es hoy.
- El demo de bienvenida del roadmap sigue pendiente; se hará efímero, nunca persistido.

---

## 22. Respaldo verificable y modo ejemplo (1.3.0)

- El respaldo se exporta con un sobre: `formato`, `exportadoEn`, `registros`, `checksum` y `datos`. Los archivos antiguos sin sobre se siguen importando.
- La huella usa SHA-256 con `crypto.subtle` y cae a FNV-1a cuando el navegador no expone criptografía (contextos sin HTTPS).
- Al exportar se puede compartir con Web Share (WhatsApp, correo, Archivos) o descargar el archivo.
- “Probar un respaldo” valida estructura, huella y conteos sin escribir nada; solo entonces marca la copia como verificada.
- La interfaz dice “huella”, no “checksum”: detecta daños, no autentica al autor.
- El modo ejemplo se genera en memoria, nunca se persiste ni se exporta; “Empezar con mis datos” crea un documento vacío y descarta el ejemplo.
- Pendiente: registrar el service worker con un aviso de actualización antes de prometer offline en producción.

---

## 23. Cierre semanal y benchmark de almacenamiento (1.4.0)

- El cierre semanal es solo lectura: últimos 7 días contra los 7 anteriores, con “Lo que entró”, “Lo que salió”, “Te queda libre”, top 3 de gastos y presupuestos al 80 %.
- No se guarda un documento de cierre ni se envía nada: se calcula al vuelo desde los movimientos.
- El benchmark (`scripts/benchmark-storage.mjs`) muestra 48 % de 5 MB a 10 años y 96 % a 20 años. No se migra a IndexedDB; se muestra el uso en ajustes y se archivará por año solo si hace falta.
- Ajustes muestra “Datos: X KB · Y % de 5 MB”.

---

## 24. Service worker con actualización explícita (1.5.0)

- El SW se registra en HTTPS y en `localhost` solo con `?sw=1`, para no servir versiones viejas durante el desarrollo.
- Precache atómico por versión (`clara-shell-vN`); navegación y assets salen del mismo caché para no mezclar HTML y JS.
- Sin `skipWaiting()` automático: la versión nueva espera y se avisa con un banner; al aceptar se envía `SKIP_WAITING`, se limpian cachés viejas y se recarga una sola vez.
- No se usan nombres de archivo con hash todavía; se reevaluará si aparece un despliegue parcial.
- Verificado en local: registro, modo avión, aviso de v10, actualización y regreso a v9 sin cachés huérfanas.

## 25. Pausar y validar antes de agregar producto

- Tres IAs coincidieron: la funcionalidad actual alcanza para el piloto; el riesgo está en el hábito y en la confianza, no en el código.
- Antes del piloto solo faltan HTTPS, pruebas en teléfonos reales y el ensayo de restauración/actualización.
- No se agregan categorías editables, nube, multi-dispositivo, reportes ni CFDI durante el piloto.
- Se aclara en la interfaz que “te queda libre” son ingresos menos egresos registrados, no efectivo en caja.
- Se retira “Categorías: próximamente” del menú.
- Plan y criterios de cancelación en `docs/piloto-clara.md`.
