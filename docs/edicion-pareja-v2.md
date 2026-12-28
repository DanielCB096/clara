# Edición Pareja — Plan 2027 (v2.0.0)

**Fecha:** 2026-12-28
**Rama:** `plan-2027` (sobre `main` en `87c6b73`, versión 1.5.1)
**Motivo:** llevar en pareja los gastos, ingresos y el fondo de Japón del plan
`docs/plan-vida-2027.md` (proyecto `C:\proyectos\2027`).

## Qué cambió

### Esquema v2 (migración automática desde v1)

- `VERSION_ESQUEMA = 2`.
- `ingresos[]` y `egresos[]` agregan `persona`: `comun` | `el` | `ella`.
  Los movimientos v1 se migran como `comun`.
- `reglasRecurrentes[]` agregan `tipo`: `ingreso` | `egreso` (v1 → `ingreso`) y
  `persona` (v1 → `comun`).
- Nueva colección `fondos[]`:
  ```json
  {
    "id": "fondo-japon",
    "nombre": "Fondo Japón",
    "categoriaId": "cat-egr-ahorro-japon",
    "saldoInicial": 800000,
    "objetivo": 12300000,
    "fechaObjetivo": "2028-05-15",
    "nota": "",
    "creadoEn": "…",
    "actualizadoEn": "…"
  }
  ```
  El avance no se guarda: se calcula como
  `saldoInicial + Σ egresos de su categoriaId` (todo el historial). Si se elimina
  la categoría vinculada, `eliminarCategoria` lo bloquea.
- `migrar()` es idempotente y conserva campos desconocidos. El respaldo y la
  validación aceptan documentos v1 sin `fondos`.

### Lógica nueva en `core.js`

- `PERSONAS`, `esPersonaValida`, `normalizarPersona`, `etiquetaPersona`.
- `crearIngreso` / `crearEgreso`: validan y guardan `persona`.
- `crearReglaRecurrente`: valida `tipo` y `persona`.
- `generarRecurrentesPendientes`: genera ingresos **y egresos**; devuelve
  `generados`, `generadosIngresos`, `generadosEgresos`. Sigue siendo idempotente
  por `reglaId + fecha` en la lista que corresponde.
- `proximasOcurrencias`: incluye `tipo` y `persona`.
- `resumenPorPersona(datos, mes)`: ingresos, egresos y balance por persona.
- `crearFondo`, `mesesHasta`, `calcularFondos(datos, hoy)`: saldo actual,
  faltante, porcentaje, meses restantes, sugerido mensual y `completo`.
- `generarCSV(datos)`: columnas `Fecha,Tipo,Categoría,Monto,Persona,Nota`,
  ordenado por fecha, con escape RFC 4180.
- `fusionarDatos`: también fusiona `fondos` por `id`/`actualizadoEn`.
- `contarRegistros`: agrega `fondos` (sin cambiar `total`, que sigue siendo
  ingresos + egresos + pendientes para no romper respaldos previos).

### Interfaz

- Nueva pestaña **Fondos** (crear, editar, eliminar; barra de avance, faltante,
  sugerido mensual). Tarjeta de fondos en el dashboard.
- **Por persona este mes** en el dashboard (Común / Él / Ella).
- Selector de persona en formularios de ingreso y egreso y en la captura rápida
  (Común / Él / Ella). Insignia de persona en cada movimiento.
- **Frecuencia** también en el formulario de egreso. El dashboard lista próximos
  movimientos recurrentes (ingreso y egreso) y el botón **Administrar** abre un
  diálogo para pausar, reactivar o eliminar reglas.
- **Configuración → Exportar CSV (Excel)** (UTF-8 con BOM).
- `data-goto` y la vista se resuelven por `data-view`; el 5.º tab es `fondos`.

### Semilla del plan

- `scripts/generar-semilla-plan-2027.mjs` → `semilla/plan-2027.json`
  (respaldo verificable con huella SHA-256).
- Categorías y presupuestos del plan desde abril 2027 (total $36,967/mes).
- 10 reglas recurrentes: sueldo de él ($18,300, persona `el`) y 9 gastos fijos
  ($17,880, persona `comun` salvo consultorio `ella`).
- Fondo Japón: saldo inicial $8,000, meta $123,000, fecha 2028-05-15.
- 6 pendientes con las compuertas del plan (15-ene, 7-feb, 31-mar, 30-sep,
  15-oct-2027 y 1-may-2028).
- La semilla no trae movimientos; las reglas generan enero de 2027 en adelante.

## Pruebas

- `tests/pareja.test.js`: 18 pruebas nuevas (personas, migración, reglas de
  egreso, resumen por persona, fondos, CSV, respaldo/fusión).
- `tests/semilla.test.js`: integridad y coherencia de la semilla.
- `tests/core.test.js` y `tests/storage.test.js`: actualizadas dos expectativas
  (versión 2 y conteo con `fondos: 0`).
- Total: **110 pruebas verdes**, `npm run check` limpio.
- Flujo verificado en navegador (localhost:4173): modo ejemplo, carga de
  semilla, captura rápida con persona, alta de egreso único y recurrente, fondo
  que sube con «Ahorro Japón», pausar/reactivar regla, crear/eliminar fondo e
  importar la semilla con reemplazo.

## Límites que siguen vigentes

- Sin sincronización entre dispositivos ni cuentas: un solo dispositivo “oficial”
  a la vez; para dos teléfonos hay que exportar/importar (fusionar).
- Sin backend, sin conciliación bancaria, sin CFDI.
- `localStorage` (~5 MB); exportar respaldo con frecuencia.
- El fondo se calcula por categoría: si se registran egresos ajenos al ahorro en
  «Ahorro Japón», también sumarán. No hay retiros del fondo (se puede ajustar
  saldo inicial o corregir movimientos).
- No incluye aún módulo de peso/ejercicio ni el itinerario del viaje.
