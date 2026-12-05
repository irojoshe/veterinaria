# Estados de operación + ajustes móviles de Servicios

## Objective

1. Crear la página `/admin/operacion` ("Estados de operación"), hoy enlazada en el sidebar pero inexistente.
2. Ajustar la vista móvil de `/servicios`: tipografía del hero, filtros funcionales, ancho de tarjetas y reestructuración del CTA "¿No sabes qué servicio elegir?".

## Problem

- `navItems.tsx` enlaza a `/admin/operacion` pero no hay `page.tsx`: el enlace muere.
- En móvil, `/servicios` usa `px-20` (80px por lado) en todas las secciones: las tarjetas quedan estrechas y el h1 de `text-52` corta palabras de forma tediosa.
- Los chips de categoría ("Todos los servicios · 10", "Bienestar y prevención", "Cuidados específicos") son estáticos: sin clic, sin conteos reales, sin animación.
- El CTA "¿No sabes qué servicio elegir?" apila mal en teléfono (h2 de 32px, padding generoso, botón sin ancho completo).

## Scope

- `src/lib/services/notificaciones.ts` — `getNotificacionesConteos()` (una query lineal, solo columna `estado`).
- `src/app/admin/(panel)/operacion/page.tsx` — página de estado del sistema (nuevo).
- `src/app/admin/(panel)/operacion/_components/TarjetaEstado.tsx` — tarjeta de indicador con tono (nuevo).
- `src/app/(public)/servicios/page.tsx` — padding responsive `px-6 md:px-20`, h1 `text-32 md:text-52`, extracción de catálogo, CTA móvil.
- `src/app/(public)/servicios/_components/CatalogoServicios.tsx` — chips funcionales + grid con animación (nuevo, cliente).
- `src/styles/globals.css` — token `--animate-fade-up` + `@keyframes` en `@theme`.

## Constraints

- Filtros de servicios sin cambiar el schema: solo columnas existentes (`duracion_minutos`, `precio`, `nombre`). Sin migrations, sin RPC, sin tocar RLS.
- Sin `SELECT *`: `getNotificacionesConteos` selecciona solo `estado`.
- Una query lineal por función, sin queries en bucles.
- Componentes por debajo de 150 líneas.
- El párrafo del hero (`text-18`) no se encoge: el usuario lo fijó como mínimo.
- Sin commits ni push (el usuario commitea).

## Filter logic (fits DB)

La tabla `servicios` no tiene columna de categoría. Filtro por duración (columna real ya mostrada en las cards):

- `Todos los servicios · N`
- `Hasta 30 min · n` (`duracion_minutos <= 30`)
- `Más de 30 min · n` (`duracion_minutos > 30`)

Conteos calculados en cliente desde los datos reales; estado activo con `aria-pressed` + transición; grid con `motion-safe:animate-fade-up` y `key` para reanimar al cambiar de filtro; estado vacío "No hay servicios…".

## Checklist

- [x] T1 — `getNotificacionesConteos()` en `notificaciones.ts` (una query `.select('estado')`, reduce lineal)
- [x] T2 — `TarjetaEstado.tsx` (tonos neutral/pending/error/ok)
- [x] T3 — `operacion/page.tsx` con secciones Notificaciones / Citas / Registros + hints de atención
- [x] T4 — `globals.css`: `--animate-fade-up` + keyframes
- [x] T5 — `CatalogoServicios.tsx`: chips funcionales + grid animado + vacío
- [x] T6 — `servicios/page.tsx`: `px-6 md:px-20`, h1 responsive, br oculto en móvil, CTA móvil
- [x] T7 — Verificación: `npx tsc --noEmit` exit 0

## Acceptance criteria

- `/admin/operacion` renderiza con datos reales (conteos de notificaciones, distribución de citas, totales) y el enlace del sidebar funciona.
- Los chips de `/servicios` filtran de verdad, muestran conteos reales, tienen estado activo y animación.
- En teléfono: h1 del hero no corta palabras, tarjetas más anchas (padding 24px por lado), CTA legible y botón a ancho completo.
- `npx tsc --noEmit` exit 0.

## Route

Direct inline (instrucción del usuario de ejecución sin delegar). Evidencia acotada: lectura de services/types existentes + una hoja de tareas previa (`servicios-datos-reales.md`) que ya valida el schema real de `servicios`.

## Verification evidence

- `npx tsc --noEmit` → exit 0 (2026-12-05) tras T1–T6.
- Líneas: operacion/page.tsx 126, TarjetaEstado.tsx 37, CatalogoServicios.tsx 94, servicios/page.tsx 83, notificaciones.ts 67 (todas <150).
- Schema `servicios` sin columna de categoría (confirmado en `odd/tasks/servicios-datos-reales.md` y en las 7 columnas de `COLUMNAS_SERVICIO`); filtro por `duracion_minutos` es la única lógica de grupo fiel a la BD sin migración.
- Convención de padding móvil verificada en hermanos: `px-6 md:px-20` (mascotas, contacto, cita, [slug]).
- Sin `next build` local (lightningcss Windows) ni verificación visual en navegador: limitación del entorno, no del código.

## Progress

- [x] T1–T7 — Implementación y verificación (sin commit: el usuario commitea).
