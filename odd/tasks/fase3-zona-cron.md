# Fase 3 — Zona horaria dinámica + cron Supabase

Objetivo: detectar/guardar la zona del administrador (24 h, validada con `pg_timezone_names`), adaptar los recordatorios a `admins.zona_horaria`, crear los tres cron de Supabase y una prueba Resend aislada.

Restricciones duras del brief: `EMAIL_SEND_ENABLED=false`; sin commits/push/despliegues; sin tocar trigger/funciones Fase 2, RLS, índices ni lógica de citas; sin tablas nuevas ni servicios; sin delegar; SQL en bloques individuales esperando cada resultado; Netlify `*/5` intacto; una tarea a la vez con informe.

## Tareas

- [x] T1 Auditoría 3.1 — `cron.job`/`job_run_details` vacíos, `TimeZone=UTC`, sin GUC `pg_cron`, auxiliar confirmado (NOTAKE NOTICE-swallow → verificar con `net._http_response`), claims compartidos. Informe entregado y aprobado.
- [x] T2 Columnas `admins` confirmadas (`zona_horaria text`, `zona_horaria_verificada_at timestamptz`, ambas NULL) + 2 filas de admin + 1196 zonas IANA. Revisión de código: patrón `getSession` + fila propia + RLS `admins_actualiza_propio`; entrada en `(panel)/layout.tsx`; `BUSINESS_TIME_ZONE` usado en `config.ts:112,135`, `ventana.ts`, tests.
- [ ] T3 Detección diaria — **RPC creada en BD** (versión endurecida del usuario: btrim, clock_timestamp, guardia de 24 h DENTRO del UPDATE, REVOKE de anon y service_role; authenticated ✓, security invoker, search_path=''). Código: `zona-horaria/actions.ts` (comprobar/guardar — guardar maneja 0 filas = vigente sin error), `zona-horaria/verificar-zona.tsx` (Intl, una vez por montaje), montaje en layout. **Código + `npx tsc --noEmit` ✅; pendiente prueba real desde panel** (1ª entrada guarda; fila en admins; 2ª entrada <24 h no repite).
- [ ] T4 Recordatorios → `admins.zona_horaria` como fuente de verdad en `generarRecordatorios` (una query; NULL ⇒ `omitido`, sin inventar zona; regla de zona entre 2 admins: última verificada). No tocar `event_key` ni dedup; `BUSINESS_TIME_ZONE` se conserva.
- [ ] T5 Cron `huellavet_notificaciones_recuperacion` — `0 * * * *` → auxiliar con centinela `…0001`, modo `recuperacion` (lote 6, claims/backoff intactos).
- [ ] T6 Cron `huellavet_recordatorios_diarios` — guardia horaria en SQL: invocar sólo cuando sean ~07:00 en `admins.zona_horaria` (DST + offsets 30/45 min), sin tocar TimeZone global; SQL primero, explicación de generación única por día local.
- [ ] T7 Cron `huellavet_limpieza_cron` — `30 3 * * *`, delete de `cron.job_run_details` con `end_time < now() - interval '7 days'` (NULL = activas, no se tocan).
- [ ] T8 Prueba Resend aislada a `onboarding@resend.dev` (inspeccionar test existente; no bloquea; sin clientes; flag sigue `false`).
- [ ] T9 Cierre: verificaciones del brief + `npx tsc --noEmit` + build WSL + informe final.

## Estado

T1 ✅ · T2 ✅ · T3 en curso (RPC creada + código ajustado a 0 filas + tsc ✅; espera prueba del panel) · T4–T9 pendientes.
