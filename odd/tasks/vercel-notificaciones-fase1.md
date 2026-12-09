# Fase 1 — Estabilizar el procesador de notificaciones (defectos C1–C9)

## Objetivo

Corregir y estabilizar el procesador actual de notificaciones (Netlify) antes de
cualquier migración a Vercel, validando en modo simulación sin enviar correos ni
modificar datos de Supabase.

## Problema / por qué

La auditoría de la Fase 0 identificó 9 defectos (C1–C9) que hacen que el worker
pierda datos, consuma presupuesto mal y enmascare errores de configuración.
Migrarlos tal cual a Vercel propagaría los mismos defectos.

## Alcance autorizado (Fase 1)

- `src/lib/email/**`, `netlify/functions/procesar-notificaciones.mts`
- Pruebas nuevas en `tests/**` + `tsconfig.test.json`
- `.env.local`: poner `EMAIL_SEND_ENABLED=false` (restricción del plan)
- **NO** commit/push (los hace el usuario)
- **NO** SQL, tablas, índices, RLS, RPC ni datos de Supabase
- **NO** segundo proveedor ni columna `provider`
- **NO** Fase 2+ sin autorización expresa

## Ruta declarada

Inline (direct) — el usuario instruyó explícitamente "no delelegues nada y
ejecuta tú mismo", lo que anula los triggers de delegación para esta fase.

## Checklist de tareas

- [x] T1 C1 — `lectura.ts`: mapear `servicio_nombre_snapshot` → `servicio_nombre`
- [x] T2 C2 — `reservas.ts`: `listarAgotadas` + `cerrarAgotadas`; reporte en
      simulación, cierre sólo en modo envío; `InformeProceso.agotadas`
- [x] T3 C3 — registry de proveedores en `providers/index.ts`; `ConfigEmail.proveedor`
- [x] T4 C4 — reloj único: `fechaLimite` absoluta netlify → dispatcher → envio
- [x] T5 C5 — `envio.ts`: envío y cierre en bloques separados; cierre fallido
      tras envío aceptado se reporta, no se reescribe como fallo
- [x] T6 C8 — `dispatcher.ts`: validar config ANTES de consultar Supabase
- [x] T7 C9 — `enlace.ts`: resultado discriminado
      (`PROPUESTA_NO_DISPONIBLE` vs `CONFIG_INCOMPLETA`); `config.ts` devuelve
      `avisos` en modo simulación (secretos faltantes visibles sin bloquear)
- [x] T8 Pruebas para C1–C9 (`node --test`, stub de `server-only`)
- [x] T9 `npx tsc --noEmit` + `tsc -p tsconfig.test.json` + `node --test` en verde
- [x] T10 Corrida de simulación real con snapshot de `notificaciones` idéntico
- [x] T11 Informe de fin de fase (archivos, explicación, pruebas, resultados,
      riesgos) y PARADA esperando autorización para Fase 2

## Restricciones (del plan, todas obligatorias)

1. `EMAIL_SEND_ENABLED=false` durante toda la fase.
2. Sin ejecutar SQL ni modificar tablas/índices/RLS/RPC/datos de Supabase.
3. No alterar las 8 citas reales ni procesar notificaciones históricas
   (`EMAIL_SEND_AFTER` se mantiene).
4. Sin segundo proveedor ni columna `provider`.
5. Resend: distinguir `daily_quota_exceeded`, `monthly_quota_exceeded`,
   `rate_limit_exceeded` vía `error.name` del SDK; sin clave `full_access`.
6. Sin Redis, colas externas, nuevas tablas ni infraestructura.
7. Convención: queries explícitas (nunca `SELECT *`), sin estilos inline.
8. Archivos preferiblemente <150 líneas; sin dependencias nuevas.
9. Una fase: entregar resultados y pararse.

## Criterios de aceptación

- C1–C9 corregidos con prueba que los cubra.
- `npx tsc --noEmit` → exit 0.
- Suite `node --test` → todos en verde.
- Corrida de simulación: snapshot de `notificaciones` idéntico antes/después,
  cero llamadas al proveedor, cero UPDATE/INSERT.
- Informe entregado; sin commit; sin Fase 2.

## Progreso

- [x] Exploración y diseño C1–C9 (previo a esta fase)
- [x] T1–T11 completados (2026-12-07)

### Evidencia de verificación

- Ruta por tarea: **inline (direct)** — el usuario prohibió delegar.
- `npx tsc --noEmit` → exit 0.
- `npx tsc -p tsconfig.test.json` → exit 0 (incluye el handler Netlify).
- `npm test` → 32/32 pruebas en verde (`node --test`, 8 suites C1–C9).
- Corrida de simulación real (`node --env-file=.env.local … corrida.js`):
  `identico: true` sobre 6 filas de `notificaciones`; modo `simulacion`;
  1 borrador renderizado; 0 envíos; 0 escrituras; exit 0.
- `EMAIL_SEND_ENABLED=false` verificado en `.env.local` antes y después.
- Sin commit; sin SQL; sin Fase 2.

### Inferencias documentadas (T11)

- **C6**: clasificación por `error.name` del SDK
  (`daily_quota_exceeded`/`monthly_quota_exceeded`/`rate_limit_exceeded`):
  diaria y de tasa reintentables, mensual permanente — inferida de la
  restricción 5 del plan (el diseño previo sólo detallaba C1–C5, C8, C9).
- **C7**: resumen de cabeceras `x-ratelimit-*` (whitelist de 3 claves) en el
  motivo del error, acotado a 300 caracteres — inferida de la misma
  restricción 5.
