# Roadmap 1.2 — mejoras acordadas tras el debate entre IAs

**Fecha:** 2026-11-27
**Base:** Clara 1.1.0 (63 pruebas, CI, recordatorio de respaldo).
**Método:** tres IAs con roles distintos (producto, arquitectura y UX) propusieron
tres mejoras cada una; después se criticaron entre sí y negociaron un orden único.

## Punto de partida del debate

| IA | Rol | Propuestas iniciales | Postura en la ronda 2 |
|---|---|---|---|
| ChatGPT | Producto y retención | Cierre semanal, flujo a 30 días, captura rápida | Acepta seguridad primero; mantiene el cierre semanal y pospone la monetización |
| Claude | Arquitectura y confiabilidad | Respaldo verificable, red de seguridad de migraciones, IndexedDB | Cede IndexedDB a “solo medir” y el cifrado; exige snapshot y respaldo probado |
| Gemini | Operación y UX | Captura en 3 toques, bienvenida con demo, lenguaje cotidiano | Cede el microcopy suelto para integrarlo al cierre semanal; exige demo y captura |

## Consenso

1. **Los datos primero, pero sin sobreingeniería.** Nadie defiende IndexedDB
   para 5 MB de datos ligeros: se mide y se decide con evidencia.
2. **El respaldo debe probarse, no solo recordarse.** El checksum y la
   validación son internos; la interfaz habla en lenguaje llano.
3. **La captura es la puerta de entrada.** Sin datos no hay cierre semanal ni
   respaldo que valga.
4. **El demo debe ser efímero.** Vive solo en memoria: nunca se guarda en la
   clave persistida ni se exporta, para que no pueda borrar datos reales.
5. **Cobrar es prematuro.** Primero retención demostrada; el paywall en una PWA
   local tampoco se puede verificar sin backend.

## Orden de implementación (2–3 semanas)

| # | Mejora | Esf. | Origen | Por qué aquí |
|---|---|---|---|---|
| 1 | Red de seguridad: snapshot antes de migrar, escritura en doble clave, validador de esquema, rechazo de `schemaVersion` futura, pruebas de corrupción en CI | M | Claude | Protege los cambios 2–5, que tocan datos |
| 2 | Captura en 3 toques: monto primero, teclado numérico (`inputmode="decimal"`), chips de categorías frecuentes, “repetir movimiento” | S | Gemini + ChatGPT | Mayor palanca de retención |
| 3 | Respaldo verificable: checksum y conteos internos, “probar respaldo” sin escribir, Web Share con respaldo directo a WhatsApp/correo, “última copia: hace N días” | M | Claude + Gemini | Mitiga el riesgo número uno con UX real |
| 4 | Bienvenida de un paso con demo efímero y lenguaje cotidiano (“Lo que entró”, “Lo que salió”, “Te queda libre”) | S | Gemini | Comprensión en los primeros 2 minutos |
| 5 | Cierre semanal de solo lectura: entró, salió, quedó libre, top 3 categorías, presupuesto al 80 % y comparación con la semana previa | S | ChatGPT | Da motivo para volver sin tocar el esquema |
| 6 | Benchmark de 5 y 10 años y uso de almacenamiento visible en ajustes | S | Claude | Decide con datos si IndexedDB hace falta |

## Fuera de este ciclo

- **IndexedDB y archivado por año:** solo si el benchmark lo exige.
- **Cifrado AES-GCM:** el riesgo de contraseña olvidada pesa más que el
  beneficio hoy; la app ya vive offline en el teléfono.
- **Flujo proyectado a 30 días:** requiere reglas recurrentes confiables y
  disciplina de mantenimiento; siguiente ciclo.
- **Paywall o plan Plus:** decisión de modelo, no de sprint; sin backend no hay
  verificación de licencia.
- **Reportes avanzados:** complejidad sin retención demostrada.

## Decisiones de implementación

- El snapshot de migración se guarda bajo `clara:snapshot:vN` y se conserva el
  último; si la migración o la validación fallan, se restaura y se avisa.
- La escritura usa `clara:datos:next`, se valida y luego se promueve; una
  interrupción no deja el documento vivo corrupto.
- Si `schemaVersion` es mayor al conocido, Clara no abre los datos: ofrece
  restaurar el snapshot o importar un respaldo.
- El checksum (SHA-256 con `crypto.subtle`) y los conteos se guardan dentro del
  JSON exportado; la interfaz nunca muestra la palabra “checksum”.
- Web Share se usa cuando existe; si no, descarga directa. En iOS se comparte a
  Archivos o iCloud.
- Las etiquetas nuevas son solo presentación: no se renombran campos ni
  categorías, para no romper importaciones anteriores.
- El demo se genera en memoria al elegir “Ver ejemplo”; al primer movimiento
  real se descarta sin tocar `localStorage`.

## Criterio de éxito del conjunto

Piloto con 10 dueños no técnicos, 14 días, sin capacitación hablada:

- **80 %** registra su primer movimiento real en menos de 2 minutos.
- **70 %** registra 4 o más movimientos por semana.
- **80 %** restaura su respaldo en otro dispositivo sin ayuda y en menos de 5 minutos.
- **0** pérdidas de datos, incluidas las pruebas de fallos inyectados en CI.

Si falla uno de los cuatro, el ciclo siguiente se dedica a eso y no a funciones nuevas.

## Estado

Roadmap completado en 1.4.0. El 1.5.0 cierra la infraestructura offline y abre el piloto: [`piloto-clara.md`](piloto-clara.md).

- [x] 1. Red de seguridad (1.2.0)
- [x] 2. Captura en 3 toques (1.2.0)
- [x] 3. Respaldo verificable y Web Share (1.3.0)
- [x] 4. Bienvenida con demo efímero (1.3.0; el lenguaje cotidiano se integra al cierre semanal)
- [x] 5. Cierre semanal (1.4.0)
- [x] 6. Benchmark y uso de almacenamiento (1.4.0)
