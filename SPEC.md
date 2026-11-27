# Especificaciones del Proyecto Clara

> App de finanzas personales — PWA vanilla JS, offline-first, sin servidor.
> Fecha: 2026-11-18

---

## 1. Visión General

Clara es una aplicación de finanzas personales que funciona en el navegador y se instala como PWA (Progressive Web App) en el teléfono. No requiere registro, servidor ni base de datos en la nube. Todos los datos viven en el dispositivo del usuario mediante `localStorage`.

**Filosofía:** Cero dependencias externas. HTML + CSS + JavaScript vanilla puro. Privacidad total. Funciona offline.

---

## 2. Módulos Principales

### 2.1 Ingresos

Registro de dinero que entra con los siguientes campos:

| Campo | Tipo | Descripción |
|-------|------|-------------|
| Monto | Número | Cantidad de dinero recibida |
| Fecha | Fecha | Cuándo se recibió (por defecto: hoy) |
| Categoría | Texto | Clasificación del ingreso |
| Nota | Texto libre | Descripción corta (ej: "Sueldo octubre") |
| Frecuencia | Enum | `único`, `semanal`, `quincenal`, `mensual` |

**Categorías predeterminadas de ingresos:**
- Trabajo
- Freelance
- Inversiones
- Regalos
- Otros

**Ingresos recurrentes:**
- Cuando se marca una frecuencia distinta de "único", el sistema **auto-registra** automáticamente el ingreso según la periodicidad definida.
- Ejemplo: un ingreso mensual de $3,000 registrado el 1 de noviembre genera automáticamente un ingreso el 1 de diciembre, 1 de enero, etc.
- El usuario puede ver la regla recurrente y desactivarla cuando quiera.

### 2.2 Egresos

Registro de dinero que sale con los siguientes campos:

| Campo | Tipo | Descripción |
|-------|------|-------------|
| Monto | Número | Cantidad de dinero gastada |
| Fecha | Fecha | Cuándo se gastó (por defecto: hoy) |
| Categoría | Texto | Clasificación del gasto |
| Nota | Texto libre | Descripción corta (ej: "Supermercado") |

**Categorías predeterminadas de egresos:**
- Alimentación
- Transporte
- Servicios (luz, agua, internet, teléfono)
- Entretenimiento
- Salud
- Hogar
- Educación
- Ropa
- Ahorro
- Otros

**Categorías personalizables:**
- El usuario puede **crear, editar y eliminar** categorías.
- Cada categoría tiene un nombre y un color asociado para identificación visual.
- Las categorías predeterminadas también pueden modificarse.

**Presupuesto mensual por categoría:**
- El usuario establece un **límite máximo** de gasto por categoría por mes.
- Ejemplo: Alimentación = $5,000/mes, Transporte = $2,000/mes.
- Si no se establece presupuesto para una categoría, no hay límite.

**Alertas visuales de presupuesto:**
- Barra de progreso en cada categoría del dashboard.
- Colores según porcentaje del presupuesto usado:
  - **Verde:** 0-74% — Normal
  - **Amarillo:** 75-89% — Se acerca al límite
  - **Naranja:** 90-99% — Muy cerca del límite
  - **Rojo:** 100%+ — Presupuesto excedido
- Aviso visual claro cuando se supera el 100%.

### 2.3 Pendientes

Gestión de tareas simples heredada de Clara original:

| Campo | Tipo | Descripción |
|-------|------|-------------|
| Título | Texto | Nombre de la tarea |
| Fecha límite | Fecha | Cuándo debe completarse |
| Estado | Enum | `pendiente`, `completada` |
| Nota | Texto libre | Detalles adicionales (opcional) |

**Funcionalidades:**
- Crear, editar, completar y eliminar pendientes.
- Filtrar por estado (pendientes / completadas).
- Ordenar por fecha límite.
- Marcar como completada con un clic.

---

## 3. Dashboard Principal

Pantalla principal de la app con un vistazo general del mes actual:

### 3.1 Balance del mes
- **Total ingresos** del mes actual.
- **Total egresos** del mes actual.
- **Balance:** Ingresos - Egresos (positivo = verde, negativo = rojo).

### 3.2 Resumen de gastos por categoría
- Lista de categorías con el gasto acumulado del mes.
- Barra de progreso visual vs presupuesto establecido.
- Colores según nivel de alerta (verde, amarillo, naranja, rojo).
- Monto restante disponible por categoría.

### 3.3 Próximos pendientes
- Lista de pendientes pendientes ordenados por fecha límite.
- Resaltados los que vencen hoy o ya vencieron.
- Máximo 5 pendientes visibles, con enlace a ver todos.

### 3.4 Ingresos recurrentes próximos
- Lista de ingresos recurrentes que se van a registrar en los próximos 7 días.
- Muestra monto, categoría y fecha programada.

### 3.5 Navegación por mes
- Botones para navegar entre meses (← mes anterior | mes siguiente →).
- El mes actual es el predeterminado al abrir la app.

---

## 4. Gestión de Datos

### 4.1 Almacenamiento
- **localStorage** del navegador para todos los datos.
- Estructura de datos en JSON:
  ```json
  {
    "ingresos": [...],
    "egresos": [...],
    "pendientes": [...],
    "categorias_ingresos": [...],
    "categorias_egresos": [...],
    "presupuestos": {...},
    "recurrentes": [...],
    "configuracion": {
      "moneda": "USD"
    }
  }
  ```

### 4.2 Backup
- **Exportar:** Descargar todos los datos como archivo JSON.
- **Importar:** Cargar datos desde un archivo JSON previamente exportado.
- Al importar, se ofrecen dos opciones: reemplazar todo o fusionar con datos existentes.

### 4.3 Moneda
- **Una sola moneda** para toda la app.
- El usuario elige la moneda al primer uso (USD, EUR, MXN, COP, etc.).
- Se guarda en la configuración y se usa para mostrar todos los montos.
- Cambio de moneda solo afecta la visualización, no los valores almacenados.

### 4.4 Período
- Organización **mensual** para presupuesto y dashboard.
- Los datos se filtran por mes activo en el dashboard.
- Historial completo accesible navegando entre meses.

---

## 5. Tecnología

### 5.1 Stack
- **HTML5** — Estructura y semántica.
- **CSS3** — Estilos con variables CSS para tema claro/oscuro.
- **JavaScript ES6+** — Lógica de la app, vanilla, sin frameworks.
- **Service Worker** — Cache del shell y funcionamiento offline.
- **Web App Manifest** — Instalación como PWA.

### 5.2 Dependencias
- **Cero dependencias externas.** No se usan frameworks, librerías ni CDNs.
- El único requisito es Node.js para el servidor de desarrollo y tests.

### 5.3 Arquitectura de archivos

```
clara/
├── index.html          # Shell principal de la app
├── app.js              # Lógica UI: navegación, renderizado, eventos
├── core.js             # Lógica pura: cálculos, filtros, recurrentes
├── styles.css          # Estilos completos, tema claro/oscuro
├── sw.js               # Service Worker para PWA offline
├── manifest.webmanifest # Configuración PWA
├── offline.html        # Página offline
├── server.mjs           # Servidor estático de desarrollo (Node.js)
├── package.json         # Scripts de desarrollo
├── README.md            # Documentación
├── icons/               # Iconos PWA
│   ├── icon-192.png
│   ├── icon-512.png
│   └── icon.svg
├── tests/
│   └── core.test.js     # Tests unitarios de lógica pura
└── SPEC.md              # Este archivo
```

### 5.4 Diseño
- **Mobile-first** responsive.
- **Tema claro y oscuro** con toggle.
- Navegación por pestañas inferiores en móvil, lateral en escritorio.
- Colores semánticos: verde (positivo/ingresos), rojo (negativo/egresos), amarillo (alerta), azul (acciones).

---

## 6. Navegación y Vistas

La app tiene 4 vistas accesibles desde la navegación principal:

| Vista | Icono | Descripción |
|-------|-------|-------------|
| Dashboard | 🏠 | Resumen del mes, balance, gastos por categoría, próximos pendientes |
| Ingresos | 💰 | Lista de ingresos del mes, formulario para agregar, filtros |
| Egresos | 💸 | Lista de egresos del mes, formulario para agregar, filtros por categoría |
| Pendientes | ✅ | Lista de tareas pendientes, formulario para agregar, filtros |

**Vistas secundarias (accesibles desde menú o configuración):**
- Categorías: Gestionar categorías de ingresos y egresos.
- Presupuestos: Establecer y editar presupuestos mensuales por categoría.
- Configuración: Moneda, tema, backup (exportar/importar), info.

---

## 7. Reglas de Negocio

### 7.1 Auto-registro de recurrentes
- Al abrir la app, el sistema verifica si hay ingresos recurrentes pendientes de registrar para el mes actual.
- Si un ingreso recurrente mensual está programado para el día 15 y hoy es el 18, se registra automáticamente con fecha 15.
- Se registra solo si aún no existe un ingreso para esa regla en ese período.
- El usuario puede ver el historial de auto-registros y revertirlos.

### 7.2 Presupuesto
- El presupuesto se resetea automáticamente cada mes.
- No se acumulan saldos entre meses.
- Si no hay presupuesto definido para una categoría, se muestra sin barra de progreso.

### 7.3 Fechas
- Las fechas se almacenan en formato ISO 8601 (`YYYY-MM-DD`).
- El mes activo se determina por la fecha actual del dispositivo, a menos que el usuario navegue a otro mes.

### 7.4 Validaciones
- Monto debe ser un número positivo mayor a 0.
- Fecha no puede estar en el futuro para ingresos y egresos (solo para pendientes).
- Categoría es obligatoria para ingresos y egresos.
- Título es obligatorio para pendientes.

---

## 8. Pruebas

- Tests unitarios en `tests/core.test.js` con el test runner nativo de Node.js.
- Cobertura de:
  - Cálculo de balance mensual.
  - Filtrado por categoría y período.
  - Detección de recurrentes pendientes.
  - Cálculo de porcentaje de presupuesto usado.
  - Ordenamiento de pendientes por fecha.

---

## 9. Futuras Consideraciones (fuera de alcance inicial)

- Sincronización en la nube con cuenta de usuario.
- Multi-moneda con tasas de cambio.
- Gráficos de tendencias (líneas, pastel).
- Exportar a CSV/PDF.
- Categorías anidadas (sub-categorías).
- Metas de ahorro.
- Deudas y créditos.
