# Migración de notificaciones a Vercel — Fase 2, Parte A

Estado: implementado y verificado. **01/01/2027 — la integración local de
Netlify fue retirada del repositorio** (ver `docs/retirada-netlify.md`): el
ejecutor `*/5` ya no existe en el código; ejecuta Supabase (pg_cron/Edge) y
Vercel (`*/15`).

## Qué cambia

El cron de notificaciones de citas pasó a tener **dos ejecutores con el mismo
código** (histórico):

| Ejecutor | Programación | Estado |
| --- | --- | --- |
| `netlify/functions/procesar-notificaciones.mts` | `*/5 * * * *` (Netlify) | Retirado del repo (01/01/2027) |
| `GET /api/cron/notificaciones` (App Router) | `*/15 * * * *` (Vercel Schedules) | Implementado, se activa al desplegar |

Ambos llaman a `src/lib/email/worker.ts`, que contiene la orquestación
completa (recordatorios → notificaciones pendientes) con el mismo presupuesto
de 26 s y las mismas fases de solo lectura cuando `EMAIL_SEND_ENABLED` no es
`true`.

## Por qué path target y CRON_SECRET

- **Schedules de Vercel con `path`** envían el secreto `CRON_SECRET` en la
  cabecera `Authorization: Bearer …`; las invocaciones a funciones no lo hacen.
  El plan de la fase exige CRON_SECRET, así que se eligió path target.
- En plan Hobby la frecuencia mínima es cada 15 minutos (con jitter fijo de
  15 min): `*/15 * * * *` es el máximo permitido. Con Pro bajaría a 1 min.
- La route valida la cabecera antes de tocar nada: sin secreto o con secreto
  incorrecto responde `401` y no ejecuta el worker.

## `vercel.json`

```json
{
  "schedules": {
    "notificaciones": {
      "schedule": "*/15 * * * *",
      "path": "/api/cron/notificaciones",
      "requestMethod": "GET"
    }
  }
}
```

## Detalle de implementación

- `src/lib/email/worker.ts` — orquestación compartida, importable desde
  Netlify (rutas relativas, sin `next/*`) y desde la route de Vercel.
- `src/app/api/cron/notificaciones/route.ts` — `runtime: 'nodejs'`,
  `maxDuration: 60`, auth por `CRON_SECRET`, mismo formato de informe que el
  handler de Netlify.
- `netlify/functions/procesar-notificaciones.mts` — adelgazado a un wrapper
  del worker; comportamiento y logs idénticos a antes.
- `src/lib/email/templates/base.ts` — `react-dom/server` se carga con
  `createRequire` en runtime: Next 16 prohíbe ese import en la capa RSC (los
  route handlers viven ahí). El render sigue siendo síncrono y el pipeline
  preparar/dispatcher no cambió.

## Variables requeridas (dashboard de Vercel al desplegar)

Todas **sin valores en el repo**; en local ya están en `.env.local`:

- `CRON_SECRET` (≥ 16 caracteres; generada localmente, 64 hex)
- `EMAIL_SEND_ENABLED=false` hasta la fase de corte
- El resto de `EMAIL_*` / `RESEND_*` y `NEXT_PUBLIC_SUPABASE_URL` /
  `SUPABASE_SERVICE_ROLE_KEY` que ya usa el sistema de correo

## Verificación (sin despliegue)

- `npx tsc --noEmit` ✓ · `npm run build` ✓ · `npm test` **50/50** ✓
- Corrida de simulación con `.env.local`: modo simulación, 0 escrituras,
  0 envíos ✓
- Invocación real de la route: sin cabecera → 401 · secreto incorrecto → 401 ·
  secreto correcto → 200 con informe en modo simulación ✓

## Límites recordados

- Hobby: 1 ejecución/día de Cron Jobs (no aplica: usamos Schedules), Schedules
  cada 15 min; funciones hasta 300 s.
- `*/5` falla el deploy en Hobby: el schedule de Vercel debe respetar el
  mínimo de 15 min.

## Procedimiento de desactivación del procesador Netlify

> **01/01/2027 — HISTÓRICO:** la limpieza local se ejecutó en Fase 5
> (`docs/retirada-netlify.md`): código, `netlify.toml`, script de escaneo y
> dependencia `@netlify/functions` retirados del repo. Lo que sigue es el
> plan original tal como se concibió; la verificación remota de publicaciones
> antiguas no se pudo completar (cuenta de Netlify inaccesible).

**NO EJECUTAR todavía.** Requiere autorización explícita después de validar
Vercel en producción (Fase 5, condición del usuario: Netlify activo hasta
completar la validación de la migración).

Orden recomendado:

1. **Confirmar Vercel como único procesador en pruebas de producción**
   - `GET /api/cron/notificaciones` con `CRON_SECRET` responde `200` con
     informe real (no simulado) durante ≥ 48 h.
   - Sin correos duplicados: revisar `notificaciones` (una fila por
     `event_key`) y el panel de Resend.
2. **Primer corte reversible (recomendado)** — sin redeploy:
   - En el dashboard de Netlify, poner `EMAIL_SEND_ENABLED=false` en las
     variables de entorno de la función `procesar-notificaciones`.
   - La función sigue corriendo en `*/5` pero en modo sólo lectura: 0 envíos.
   - Reversible cambiando la variable de vuelta a `true`.
3. **Esperar 24 h** sin envíos originados en Netlify (logs de la función).
4. **Corte definitivo (commit aparte, con autorización):**
   - Desactivar o eliminar el schedule en `netlify.toml`.
   - Retirar `netlify/functions/procesar-notificaciones.mts` y sus
     dependencias exclusivas sólo si nada más las usa.
   - Commitear por separado para poder revertir limpio.

## Validación de migración (criterios Fase 5 §5)

Comportamiento conservado por `src/lib/email/worker.ts` (histórico: mismo
código en Netlify y Vercel; hoy Vercel y Supabase):

| Criterio | Evidencia |
| --- | --- |
| Claim atómico | `reservas.ts` (UPDATE … claim_until) |
| Idempotencia por `event_key` | índice único + cierre tras envío |
| Reintentos y backoff | `dispatcher.ts` + `intentos`/`attempt_timestamps` |
| Límite de intentos | `maxIntentos` de config |
| Control de tiempo de ejecución | `PRESUPUESTO_MS` (26 s) + `fechaLimite` |
| `EMAIL_SEND_AFTER` | `config.desdeIso` en `listarPendientes` |
| Zona horaria del negocio | `recordatorios.ts` |
| Protección `CRON_SECRET` | route + test `cron-route.test.ts` (401s) |
| Exclusión de históricos | `desdeIso` en reservas |
| Separación envío/cierre | `envio.ts` vs `cerrarAgotadas` |
| Tipos de evento conservados | `contract.ts`: solicitud_recibida, aviso_admin, confirmacion, modificacion, cancelacion, recordatorio |
