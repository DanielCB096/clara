# Benchmark de almacenamiento — 2026-11-27

**Pregunta:** ¿`localStorage` aguanta un historial real de varios años o hay que
migrar a IndexedDB?

**Método:** `scripts/benchmark-storage.mjs` genera historiales con 3 gastos
diarios, 2 ingresos al mes y 1 pendiente por semana, con las categorías y
presupuestos predeterminados. Mide el JSON compacto (lo que se guarda),
el respaldo exportado con huella y los tiempos de guardar/cargar en esta PC
(Node.js 24, Windows).

Ejecutar de nuevo:

```bash
node scripts/benchmark-storage.mjs
```

## Resultados

| Años | Registros | localStorage (caracteres) | % de 5 MB | Respaldo (bytes) | Guardar (ms) | Cargar (ms) | Respaldo con huella (ms) |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 1,173 | 252,222 | 4.8 % | 352,583 | 0.50 | 0.95 | 3.2 |
| 5 | 5,858 | 1,256,937 | 24.0 % | 1,752,780 | 2.33 | 4.34 | 8.5 |
| 10 | 11,716 | 2,514,643 | 48.0 % | 3,505,000 | 4.93 | 9.16 | 17.2 |
| 20 | 23,430 | 5,029,599 | 95.9 % | 7,008,793 | 10.80 | 20.78 | 55.2 |

## Lectura

- **10 años caben holgados:** 48 % del límite, guardado en ~5 ms y carga en ~9 ms.
- **20 años rozan el límite:** 96 %; a partir de ahí el riesgo de
  `QuotaExceededError` deja de ser teórico.
- El respaldo exportado pesa ~40 % más porque va con formato legible; no afecta
  al espacio guardado.
- La huella SHA-256 agrega milisegundos, no un problema de rendimiento.

## Decisión

- **No migrar a IndexedDB ahora.** El benchmark no lo justifica y el cambio
  tocaría la persistencia de usuarios existentes.
- **Medir en la app:** ajustes muestra “Datos: X KB · Y % de 5 MB”.
- **Archivado por año** solo si un usuario supera el 75 %; se decidirá con datos
  reales, no por adelantado.
- **Repetir el benchmark** cuando el modelo de datos agregue campos
  (por ejemplo, el cierre semanal o adjuntos).
