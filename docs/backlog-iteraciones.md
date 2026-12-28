# Backlog de iteraciones — Clara (edición pareja)

Notas de cosas detectadas por el usuario o pendientes técnicos, para revisar en
la siguiente iteración. No se implementan en la iteración en curso salvo que se
indique.

## Fondos: abonar y retirar saldo directo (reportado 2026-12-28)

**Problema:** en la pestaña Fondos no hay un botón visible para "meterle más
saldo" a un fondo. Hoy el fondo solo crece cuando se registra un **egreso en la
categoría vinculada** (p. ej. un egreso de $4,000 en «Ahorro Japón» sube el
Fondo Japón). Es poco evidente y obliga a ir a Egresos.

**Diseño acordado con las IAs (ronda 2, 2026-12-28 — ver `docs/consulta-ias-nube-2026-12-28.md`):**
- Botones **+ Abonar** y **− Retirar** directos en cada tarjeta de fondo
  (Fondos y dashboard), en modal mínimo: monto, fecha (hoy por defecto), persona
  (Común/Él/Ella) y nota opcional. Mostrar el saldo resultante antes de guardar.
- Nueva colección **`fondoMovimientos[]`** en el documento (misma sincronización
  por id + tombstones, sin tocar la RPC):
  `{ id, fondoId, tipo: 'abono' | 'retiro', monto (centavos, positivo), fecha, persona, nota, creadoEn, actualizadoEn }`.
- Movimientos **inmutables**: para corregir uno se anula/borra y se crea otro.
- **Saldo del fondo = saldoInicial + egresos de su categoría vinculada + abonos − retiros.**
  Se calcula siempre en memoria (no se guarda un saldo duplicado).
- **Un abono directo NO genera un egreso presupuestario** (evita contar dos
  veces el dinero y descuadrar el "queda libre" del mes).
- **Plan 2027:** el "ahorro del mes" debe contar las entradas al fondo
  (abonos + egresos vinculados, menos retiros) sin duplicar si alguien usa
  ambos caminos; definir una sola convención y avisarlo en la UI.
- Historial de movimientos por fondo (fecha, tipo, monto, persona, nota) y, si
  se puede, "Repetir aporte del mes pasado".
- Revisar si conviene permitir fondos sin categoría (saldo 100 % manual) para
  emergencia o respaldo.
- Hacerlo **después** del piloto de sincronización (las IAs recomiendan no
  mezclar funciones nuevas antes de validar nube/RLS/restauración).

**Mientras tanto:** registrar el ahorro como egreso en la categoría vinculada
(«Ahorro Japón»); el fondo se actualiza solo. Está explicado en el README y en
la pista de la pestaña Fondos.

## Otros pendientes técnicos

- **Cuentas y sincronización en la nube (en curso en esta iteración):** login
  para los dos, datos compartidos, Supabase + Netlify. Ver `docs/nube-cuentas.md`.
- **Sincronización en tiempo real:** la primera versión sincroniza al abrir,
  guardar, enfocar y cada cierto intervalo; valorar Supabase Realtime después.
- **Deploy real en Netlify:** pendiente de que el usuario inicie sesión en
  Netlify y cree el proyecto de Supabase.
- **Pruebas de UI automatizadas:** hoy hay pruebas de lógica (Node) y pruebas
  manuales en navegador; valorar Playwright cuando el proyecto crezca.
