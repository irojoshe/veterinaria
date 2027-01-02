# Fase 3 — Verificación de BD (T9): resultados

> Ejecutado el **27/12/2026** en el SQL Editor (sólo lectura). Complementa
> `fase3-zona-horaria-y-recuperacion.md`. **Resultado: todo en verde.**

## Resumen

| # | Verificación | Resultado |
|---|---|---|
| 1 | 3 jobs cron, sin duplicados | ✅ jobid 1, 2, 3 — todos `active=true` |
| 2 | Zona verificada en `admins` | ✅ 1 de 2 con zona (`America/Havana`); regla "última verificada" resuelta |
| 3 | Runs de cron | ✅ T5 `1 row` a las 12:00; T6 corre cada 15 min en `0 rows` (guardia "todavía no") |
| 4 | HTTP a la Edge | ✅ única fila nueva: 200 `"modo":"recuperacion"` (T5); sin llamadas de T6 = guardia correcta |

## 1. Jobs cron — sin duplicados

| jobid | jobname | schedule | active |
|---|---|---|---|
| 1 | `huellavet_notificaciones_recuperacion` | `0 * * * *` | true |
| 2 | `huellavet_recordatorios_diarios` | `*/15 * * * *` | true |
| 3 | `huellavet_limpieza_cron` | `30 3 * * *` | true |

Exactamente tres jobs, uno por tarea, sin duplicados. ✅

## 2. Zona horaria en `admins`

| user_id | zona_horaria | zona_horaria_verificada_at (UTC) |
|---|---|---|
| `0b7a445f-…10c7f` | **`America/Havana`** | 2026-12-26 15:47:33 |
| `c677f33f-…d92cc` | `null` | `null` |

- Primera detección real desde el panel (T3) persistida correctamente. ✅
- Con 2 administradores, la regla "última verificada" selecciona **Havana**
  (la única con fecha; la otra fila queda descartada por `NULLS LAST`). ✅
- **Consecuencia para T6:** 07:00 en `America/Havana` (UTC−5, sin cambio
  horario ahora) = **12:00 UTC**. El primer disparo será el **28/12 a las
  12:00 UTC** (el job se creó pasadas las 12:00 de hoy, así que el dispario
  de hoy ya había pasado).

## 3. Runs de cron (`cron.job_run_details`)

| jobname | status | return_message | start_time (UTC) | lectura |
|---|---|---|---|---|
| recordatorios (T6) | succeeded | `0 rows` | 27/12 12:45:00 | guardia activa: "aún no es 07:00" ✅ |
| recordatorios (T6) | succeeded | `0 rows` | 27/12 12:30:00 | idem ✅ |
| recordatorios (T6) | succeeded | `0 rows` | 27/12 12:15:00 | primera run tras crearlo ✅ |
| recuperacion (T5) | succeeded | `1 row` | 27/12 12:00:00 | disparo real: llamó a la Edge ✅ |

- T6 corrió a los 15 minutos de creado y en cada tick: **1ª evidencia de
  T6 verificada** (3 runs `succeeded` / `0 rows`).
- T7 (limpieza) sin runs aún: correcto, su primer tick es mañana a las
  03:30 UTC.

## 4. HTTP recibido por la Edge (`net._http_response`)

| status_code | contenido (resumen) | created (UTC) |
|---|---|---|
| 200 | `"ok":true,"modo":"recuperacion",…,"pendientes":2` | 27/12 12:00:00.248 |

- La única fila nueva es la del cron T5: cadena completa
  **pg_cron → auxiliar firmado → Edge → 200 en modo simulación**. ✅
- **No** hay filas `"modo":"recordatorios"`: es lo esperado — T6 sólo
  llama a la Edge cuando la guardia de 07:00 locales pasa; los ticks en
  `0 rows` no generan HTTP. ✅

## Qué queda para cerrar la Fase 3

| Pendiente | Cuándo / quién |
|---|---|
| T6 — primer disparo (`1 row` + HTTP `"modo":"recordatorios"`) | 28/12 ~12:00 UTC (07:00 Havana) |
| T7 — primera run (`0 rows`) | 28/12 03:30 UTC |
| T8 — prueba aislada Resend | ejecutar `tests/aislada/envio-resend.ts` (usuario) |
| T3 — re-entrada <24 h | antes de las 15:47 UTC de hoy no debe cambiar nada; después de esa hora debe re-detectar |
| T4 — commit de `recordatorios.ts`/`ventana.ts` | usuario |

**Estado: Fase 3 NO cerrada** — verificación de BD completa y en verde,
faltan las evidencias por tiempo (T6/T7), T8 y la re-entrada de T3.
