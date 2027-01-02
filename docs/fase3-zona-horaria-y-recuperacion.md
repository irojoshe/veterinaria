# Fase 3 — Zona horaria dinámica y recuperación horaria (informe)

> Informe de lo entregado en la Fase 3 hasta la fecha (27/12/2026):
> **la hora** (detección y uso de la zona horaria del administrador) y
> **el cron de recuperación** (primer job de pg_cron). El detalle de tareas
> vive en `odd/tasks/fase3-zona-cron.md`.

---

## 1. La hora — zona horaria del administrador

### Problema

Los recordatorios se calculaban con `BUSINESS_TIME_ZONE` (env fija,
`Europe/Madrid`). La regla acordada: la fuente de verdad es la zona
**verificada desde el panel por el administrador**, con detección automática
cada 24 horas. Proyecto pequeño → solución mínima: 1 RPC + 2 actions +
1 componente, sin tablas nuevas.

### T3 — Detección diaria (completada, falta re-entrada <24 h)

**Columnas** (agregadas manualmente en `public.admins`, no por nosotros):

| columna | tipo | detalle |
|---|---|---|
| `zona_horaria` | `text` NULL | IANA detectada, p. ej. `America/Argentina/Buenos_Aires` |
| `zona_horaria_verificada_at` | `timestamptz` NULL | instante de la última verificación |

**RPC `public.admin_guardar_zona_horaria(p_zona text)`** (versión final
endurecida, creada por el usuario — no recrear):

- valida contra `pg_catalog.pg_timezone_names` (btrim, rechaza null/vacío);
- `SECURITY INVOKER` + `search_path=''` → aplica la RLS de fila propia;
- sólo actualiza `WHERE user_id = auth.uid()`;
- **guardia de 24 h dentro del UPDATE**
  (`zona_horaria_verificada_at IS NULL OR <= now() - interval '24 hours'`):
  si aún no corresponde, devuelve **0 filas** (no error);
- `clock_timestamp()` como instante;
- permisos: `GRANT EXECUTE … TO authenticated`; `REVOKE` de `anon` y
  `service_role` (el panel corre autenticado; la Edge nunca la llama).

**Código (local, `npx tsc --noEmit` ✅):**

| archivo | rol |
|---|---|
| `src/app/admin/(panel)/zona-horaria/actions.ts` | `comprobarZonaHoraria()` (lee la fecha de PostgreSQL, sólo lectura) y `guardarZonaHoraria()` (Zod + RPC; ante 0 filas relee y distingue *vigente* ⇒ `ok` sin error / *sin fila* ⇒ error) |
| `src/app/admin/(panel)/zona-horaria/verificar-zona.tsx` | componente nulo: si vencieron 24 h detecta con `Intl.DateTimeFormat().resolvedOptions().timeZone` y envía; sin GPS/timers/polling/localStorage |
| `src/app/admin/(panel)/layout.tsx` | monta `<VerificarZona />` una sola vez por entrada al panel (el layout sobrevive la navegación interna) |

**Doble barrera 24 h:** el cliente no detecta si la fecha no venció, y
aunque detectara, la guardia de la RPC lo rechaza en la base.

**Estado:** 1ª detección real verificada desde el panel (fila con zona +
fecha). **Pendiente:** re-entrada dentro de las 24 h → comprobar que no
repite la detección ni cambia la fecha (no simular `auth.uid()` desde el
SQL Editor).

### T4 — Recordatorios usan `admins.zona_horaria` (código + gates ✅, sin commit)

| archivo | cambio |
|---|---|
| `src/lib/email/ventana.ts` | `ventanaDiaSiguiente(ahora, zona: string \| null)` — recibe la zona directamente; `null` ⇒ `null` (no inventa) |
| `src/lib/email/recordatorios.ts` | una sola query a `admins`: fila con `zona_horaria_verificada_at DESC` (con 2 admins manda **la última verificada**); sin zona verificada ⇒ `informe.modo = 'omitido'` sin crear filas |

Intactos: `event_key` + dedup (`cita:<uuid>:recordatorio` /
`ON CONFLICT DO NOTHING`), `EMAIL_SEND_ENABLED` como puerta de escritura,
`BUSINESS_TIME_ZONE` conservada en `config.ts`.

**Nota técnica:** este `@supabase/supabase-js` usa
`.order(col, { nullsFirst: boolean })` — no `{ nulls: 'last' }`. Con
`ascending:false, nullsFirst:false` ⇒ NULLS LAST.

**Gates:** `npx tsc --noEmit` ✅ · `npm test` **97/97** ✅.
**Sin commitear** (regla: el commit lo hace el usuario).

---

## 2. El cron — recuperación horaria (T5)

### Auditoría previa (3.1, sólo lectura)

- `cron.job` y `cron.job_run_details` **vacíos** → sin duplicados;
- `TimeZone = UTC` (configuration file) y **sin GUC `cron.timezone`** →
  los schedules se interpretan en UTC;
- auxiliar `public.pgc_notificacion_despertar(p_notification_id uuid, p_mode text)`
  (void, `SECURITY DEFINER`): firma `id:ts:mode` con `extensions.hmac`
  sha256 y `net.http_post` a la Edge con timeout 5000; **traga errores**
  (`EXCEPTION WHEN OTHERS` + `RAISE NOTICE`) → `status='succeeded'` en
  `cron.job_run_details` **no prueba** que la Edge respondió;
- Netlify (`*/5`) y Vercel (`*/15`) quedan intactos; todos comparten el
  claim optimista → sin riesgo nuevo de concurrencia.

### Job creado (27/12/2026)

| campo | valor |
|---|---|
| `jobid` | `1` |
| `jobname` | `huellavet_notificaciones_recuperacion` |
| `schedule` | `0 * * * *` (cada hora en punto, **UTC**) |
| `command` | `SELECT public.pgc_notificacion_despertar('00000000-0000-4000-8000-000000000001'::uuid, 'recuperacion');` |
| rol de ejecución | `postgres` |
| `active` | `true` |

El bloque incluyó guardas: aborta si el job ya existe o si falta el
auxiliar. **No recrear el job.**

### Por qué ambas tablas estaban vacías antes de las 12:00 UTC

pg_cron sólo dispara **en el borde del horario**. El job se creó pasadas
las 11:00 UTC → primera ejecución a las **12:00:00 UTC**. Antes de ese
disparo no existen runs: `cron.job_run_details` y `net._http_response` no
pueden tener filas nuevas. Las 5 filas de `net._http_response` con fecha
`2026-12-26` son los **tests de la Fase 2** (DNS fallido 12:22, GET 405 a
las 12:45, POSTs 200 en `"modo":"evento"` 12:53–12:56) — no son del cron.

### Bloque de verificación (correr desde las 12:01 UTC)

```sql
-- 1) La run del cron
select jobid, runid, status, return_message, start_time, end_time
from cron.job_run_details
where jobid = 1
order by start_time desc
limit 5;

-- 2) La respuesta HTTP que pg_net recibió de la Edge
select status_code, error_msg, left(content, 200) as contenido, created
from net._http_response
order by created desc
limit 5;
```

**Lectura esperada:**

- (1) fila para `jobid=1` con `status='succeeded'` — necesario pero no
  suficiente (el auxiliar traga errores);
- (2) fila nueva `created = 2026-12-27 12:00:xx`, `status_code=200` y
  contenido con **`"modo":"recuperacion"`** (el `"modo":"evento"` de ayer
  era de las pruebas manuales).

Si (1) aparece y (2) trae `5xx`/vacío/`error_msg` → ahí está el fallo real.

**Comportamiento del job:** cada hora firma y llama a la Edge en modo
`recuperacion` → procesa hasta **6** notificaciones pendientes con claims
vencidos; con `EMAIL_SEND_ENABLED=false` sólo simula (**cero correos**).

---

## 3. Estado y próximos pasos

| Tarea | Estado |
|---|---|
| T1 Auditoría cron | ✅ |
| T2 Columnas `admins` | ✅ |
| T3 Detección 24 h (RPC + panel) | ✅ código + 1ª detección; ⏳ re-entrada <24 h |
| T4 Recordatorios → `admins.zona_horaria` | ✅ código + gates; sin commit |
| T5 Cron recuperación `0 * * * *` | ✅ **verificado 27/12 12:00 UTC** (runid 1 `succeeded` + `net._http_response` 200 `"modo":"recuperacion"`) |
| T6 Cron recordatorios (07:00 zona admin) | ✅ creado `jobid=2` + 1ª evidencia (runs 12:15–12:45 `0 rows`); ⏳ primer disparo **28/12 12:00 UTC** (07:00 `America/Havana`) |
| T7 Cron limpieza `30 3 * * *` | ✅ creado `jobid=3`, activo; ⏳ 1ª run mañana 03:30 UTC |
| T8 Prueba aislada Resend | ✅ script `tests/aislada/envio-resend.ts` (misma vía de producción, destino fijo `onboarding@resend.dev`); ⏳ ejecución |
| T9 Verificación final | gates locales ✅ + **BD ✅** (ver `fase3-verificacion-t9.md`); ⏳ cierre total con T8/T6/T7/T3 |

### T9 — Gates locales (27/12, ejecutados)

| métrica | resultado |
|---|---|
| `npx tsc --noEmit` | ✅ exit 0 |
| `npm test` | ✅ **97/97** |
| `npm run build` (WSL) | ✅ exit 0 |
| `LIMITE_FILAS` (lote) | ✅ `worker.ts:10` = **6** |
| DST / zona en ventana | ✅ `ventana.ts` calcula con `Intl` sobre la zona IANA del admin (DST-safe, sin hora del servidor) |
| Regla de zona con 2 admins | ✅ última verificada (`zona_horaria_verificada_at DESC NULLS LAST`) en `recordatorios.ts` y en la guardia del cron T6 |

**Reglas vigentes:** una tarea a la vez con informe y espera; SQL en
bloques individuales; sin commits (los hace el usuario); sin desactivar
Netlify; sin crear notificaciones artificiales; sin procesar el histórico;
`EMAIL_SEND_ENABLED=false`; no avanzar al siguiente cron hasta verificar
el anterior.

**Falta confirmar de paso:** "métricas de calidad" = gates de siempre
(`npx tsc --noEmit` + `npm test` 97/97 + `npm run build`); si existe otra
lista, que la indique el usuario.
