# Piloto de Clara — plan acordado con tres IAs

**Fecha:** 2026-11-27
**Base:** Clara 1.5.0 (91 pruebas, offline registrado, respaldos verificables).
**Veredicto de las tres IAs:** **PAUSAR Y VALIDAR**. No se agregan funciones de
producto hasta tener uso real.

> “Clara ya tiene suficiente funcionalidad para probar su propuesta de valor;
> seguir programando sin observar a un dueño usarla dos semanas es invertir en
> hipótesis, no en producto.”

## Las 3 acciones antes del piloto

### 1. HTTPS + service worker en teléfonos reales

- Publicar en un hosting estático con HTTPS (Cloudflare Pages, Netlify o GitHub Pages).
- Verificar `scope` y `start_url` si se publica en una subruta.
- Instalar en Android Chrome y en iPhone Safari (pantalla de inicio).
- Modo avión: abrir, capturar 3 movimientos, cerrar, reabrir el teléfono.
- Confirmar que el aviso de nueva versión aparece y que “Actualizar” recarga una vez.

### 2. Ensayo de restauración y actualización, de punta a punta

- Exportar por WhatsApp/correo, borrar los datos del sitio, importar y comparar totales.
- Repetir en iPhone: es donde el almacenamiento puede purgarse.
- Publicar una versión trivial con un usuario ya instalado y confirmar:
  banner, una sola recarga, datos intactos.
- Si la restauración falla en un teléfono real, **no hay piloto**.

### 3. Reclutar 3–5 dueños y observar 14 días

- Instalación asistida el día 0 (30 segundos, en su teléfono).
- Evitar el navegador interno de WhatsApp: abrir el enlace en Safari/Chrome.
- Llamadas o visitas los días 3, 7 y 14.
- Sin capacitación larga ni funciones nuevas durante el piloto.

## Desacuerdos resueltos

| Tema | Resolución |
|---|---|
| Guía de instalación | No bloqueante como documento; instalación asistida y aviso de “ábrelo en Safari/Chrome” |
| Assets con hash | No hacen falta todavía: precache atómico + navegación del mismo caché + sin `skipWaiting` automático |
| Modo ejemplo | Se queda, secundario; el botón principal es empezar con datos reales y el banner “Datos de ejemplo” es permanente |
| “Te queda libre” | Se agrega aclaración visible: ingresos menos egresos registrados, no efectivo en caja |

## Criterios de éxito

- **3 de 5** dueños registran movimientos en **≥10 de 14 días**.
- **Primera captura real ≤60 segundos** desde abrir el enlace, sin ayuda.
- **1 respaldo exitoso por WhatsApp/correo** por dueño, sin soporte técnico.
- **Cero pérdidas de datos** y cero errores de recuperación.
- Al menos **3 de 5** quieren seguir usándola al día 14.

## Condición de cancelación

Clara no vale la pena seguir si, con instalación asistida y 5 dueños:

- menos de 2 de 5 capturan en ≥10 de 14 días, **y**
- nadie puede decir qué hizo con el número de “queda libre” o por qué dejó de abrirla.

Una pérdida de datos real detiene el piloto hasta corregirla, sin importar las métricas.

## Qué NO tocar durante el piloto

- Esquema de datos y formato de respaldo.
- Cálculo de “queda libre” y definición de la semana.
- Service worker y estrategia de caché, salvo fallo comprobado.
- Categorías editables, nube, multi-dispositivo, reportes o CFDI.
- Funciones pedidas por una sola persona.

Solo se corrigen pérdida de datos, números incorrectos o bloqueos de captura.

## Guion de observación

Preguntas abiertas, sin defender el producto:

1. ¿Qué anotaste hoy y qué no?
2. ¿Qué crees que significa “te queda libre”?
3. ¿Qué hiciste con ese número esta semana?
4. ¿Cuándo no tenías Clara, cómo lo resolvías?
5. ¿Qué fue lo más molesto de anotar?
6. Si mañana desaparece, ¿qué extrañarías?

## Calendario

| Día | Acción |
|---|---|
| 1–2 | Publicar HTTPS, probar SW y restauración en Android/iOS |
| 3 | Instalar a los primeros dueños y observar la primera captura |
| 7 | Llamada: hábito, dudas, uso del cierre semanal |
| 14 | Cierre: métricas, respaldos, decisión |
| 15 | Definir siguiente ciclo con datos, no con opiniones |
