# Fase 4 — Validación integral

**Objetivo:** validar funcionamiento, seguridad, recuperación y calidad de la migración
Notificaciones → Supabase, sin rediseñar nada. **Una tarea a la vez, espera de revisión
entre tareas, sin repetir evidencias válidas.**

**Reglas duras (resumen del brief):** una auditoría consolidada por consulta; una prueba
HTTP por escenario sólo si hace falta; sin polling; sin notificaciones artificiales;
sin tocar citas/claims/RLS; `EMAIL_SEND_ENABLED=false`; Netlify y Vercel intactos; sin
commits/pushes sin permiso; parar y preguntar entre tareas.

## Tareas

- [x] **P4.1 Auditoría del estado final** — entregado y con resultados del usuario
      (30/12): trigger + 2 funciones ✓; jobs 1/2/3 `succeeded` (T7 corrió 30/12
      03:30 ✓); estados: 4 pendiente / 2 enviada / 1 error, claims todos 0;
      pg_net últimas 6: 3×200 recuperación + **3 timeouts de 5 s (14:00/15:00/
      17:00 UTC)**. Hallazgo: timeouts intermitentes reales → llevar a P4.5.
      Origen de `enviada`/`error` sin explicar en el bloque → P4.8. Espera revisión.
- [x] **P4.2 Seguridad HMAC** — **inspeccionado, cobertura completa SIN operaciones
      nuevas**: `hmac.ts` (VENTANA_MS=300_000, cadena `id:ts:mode`, SHA-256,
      TextEncoder UTF-8, comparación constante) + tests unitarios en
      `tests/email/edge-function.test.ts`: válida ✓, alterada ✓, **ts pasado
      caducado ✓ (línea 59)**, ts futuro ✓, mode-cubertura ✓, vector vs pgcrypto ✓;
      producción reutiliza Fase 2 (200/401/405) y T5 (200 hoy). Secretos
      compartidos probados en producción por los 200. **Cierre propuesto:
      COMPLETADO sin añadir tests ni llamar HTTP** — a espera de aprobación.
- [x] **P4.3 Los tres modos** — CERRADO 30/12:
      · `evento` ✅ `index.ts:111` `soloIds` + tests `edge-function.test.ts:100-139`;
      · `recuperacion` ✅ T5 (2 pendientes, 0 procesados, 3×200) + `LIMITE_FILAS=6`
      + elegibilidad `reservas.ts` + tests agotadas;
      · `recordatorios` ✅ firing 28/29/30/12 11:00 UTC `1 row` (1×/ día) =
      **07:00 Havana real** (Cuba UTC−4 todo el invierno, IANA 2026f; guardia
      correcta). ⚠️ respuesta HTTP `recordatorios` **NO VERIFICABLE** (esas filas
      ya no están en `net._http_response`; alternativa aislada propuesta: logs de
      la Edge en el Dashboard). Ventana/DST: código `ventana.ts` ✓, sin test unitario.
- [x] **P4.4 Claims y concurrencia** — inspeccionado 30/12:
      · `reclamarFila` (`reservas.ts:131-153`): UPDATE condicional
      (`id` + `estado='pendiente'` + claim null/vencido) → sólo un ganador,
      perdedor recibe 0 filas (`maybeSingle` → null);
      · `condicionClaim` (`:26-28`) aplicado en listar (`:45`, `:84`) y reclamar
      (`:147`); incremento de intentos EN el claim (`:139-144`);
      · tests reutilizados: "claim perdido: otro worker ganó" (segundo ejecutor
      no procesa), "backoff con claim_until futuro", c5/c4 (cierre condicional);
      · gap menor: sin test explícito de **claim vencido → recuperable** (la
      condición está en código, 1 línea, 3 usos). Preguntar si se añade.
- [x] **P4.5 Backoff e intentos** — CERRADO 30/12, todo reutilizado, sin tests
      nuevos: `attempt_timestamps`+`last_attempt_at` en el claim
      (`reservas.ts:142-143`); backoff `base × 2^min(intentos−1, 8)` (`:155-158`,
      base `EMAIL_RETRASO_MS`=300000); máx 3 intentos (`config.ts:115`, clamp 1–3,
      alineado con el CHECK — test `edge-function.test.ts:20`); claims vigentes
      excluidos / vencidos reclamables (`condicionClaim` `:45`/`:147`); agotadas
      → `listarAgotadas .gte` → `cerrarAgotadas` (test C2); lote ≤6; DNS/timeout/
      SDK → reintentable (C6/C7); **timeout pg_net con recuperación real**:
      30/12 timeouts 14/15/17 → 200 en 16/18/19 (auxiliar traga, cron reintenta);
      error de procesador → `error` permanente, nunca excepción.
- [~] **P4.6 Idempotencia/deduplicación** — código inspeccionado 30/12,
      **lado cliente COMPLETADO**, falta verificación DB (SQL de sólo lectura
      entregado, pendiente de corrida):
      · envío: `resend.ts:84` SDK con `idempotencyKey = fila.event_key`
      (`preparar.ts:74`, semántica en `contract.ts:70-76`);
      · tests: `confirmacion-reprogramacion.test.ts:70` (idempotencia =
      event_key) + `envio-reintentos.test.ts:41` (el proveedor lo recibe);
      · recordatorios: dedupe doble capa — pre-lectura de `event_key`
      existentes y skip (`recordatorios.ts:101-117`) + RPC
      `_cita_insertar_notificacion(p_event_key)` con `ON CONFLICT DO NOTHING`
      documentado (`:14`);
      · claves deterministas `cita:<uuid>:<tipo>` (SQL confirmación `:140`,
      recordatorio `:116`);
      · **pendiente DB**: constraint UNIQUE de `event_key` y cuerpo del RPC
      viven en Supabase (no en el repo) — sólo lectura: ver SQL en el mensaje
      de entrega. Sin inserts en producción (respetado).
- [~] **P4.7 Aislamiento errores de correo** — ejecutado 30/12, casi cerrado:
      · **T8 EJECUTADO por primera vez** (compile `tsconfig.test.json` +
      `node --env-file=.env.local`): llegó a Resend, API key válida,
      clasificación **en vivo** `RESEND_403 validation_error: The huellavet.com
      domain is not verified` → `reintentable:false` (definitivo) — exactamente
      la regla de C7. Exit 1 porque el dominio del `EMAIL_FROM` no está
      verificado en Resend = el pendiente del kit de dominio. **Falta**: la
      aceptación `ok:true` (exit 0) — requiere verificar el dominio, o reintentar
      con el remitente de prueba `onboarding@resend.dev` hacia el email de la
      cuenta Resend (sólo permite enviarse a uno mismo, docs Resend).
      · Aislamiento: `envio.ts:51-134` — cada bloque (claim, carga/envío,
      cierre) con `try/catch` + `continue`; contadores según el envío, no según
      el cierre (`:95-98`); `ENVIO_ACEPTADO_CIERRE_FALLIDO` no reescribe
      mintiendo (`:111-117`). Mismo patrón en `simulacion.ts:22-42`.
      · Tests: c5 (4), c6-c7 (3), envio-reintentos, c2, aceptacion-envio.
      · Suite fresca: **97/97 pass, 0 fail, 16.5 s** (30/12).
- [x] **P4.8 Simulación y protección** — CERRADO 30/12:
      · flag off ✓ (`.env.local`, re-verificado en pruebas controladas);
      · **cero escrituras/envíos**: `simulacion.ts:8-11` es el único camino con
      flag ≠ true (lee + renderiza borradores, ni UPDATE/INSERT/proveedor);
      `recordatorios.ts:91-96` retorna antes de insertar;
      · **los 3 triggers usan el MISMO worker en simulación**: Edge,
      Netlify (`procesar-notificaciones.mts:1`) y Vercel
      (`route.ts:20`) → ninguno escribe con flag off;
      · logs sin secretos ✓ (grep: sólo se imprimen NOMBRES de variables,
      jamás valores — `index.ts:70`, `envio-resend.ts:27`);
      · Netlify/Vercel intactos ✓ (git: cero modificaciones en `netlify/`,
      `vercel.json` y rutas; sólo archivos nuevos sin trackear);
      · **duda P4.1 RESUELTA 30/12 (SQL del usuario)**: las `2 enviada` +
      `1 error` son **datos legacy** — `event_key = legacy:<uuid>`, creadas
      21/11 con `error = 'Fallo de conexión con el servidor SMTP'` (sistema
      SMTP anterior, migrado en bloque). Las 5 filas del sistema nuevo
      (`cita:<uuid>:<tipo>`) están todas `pendiente` → la simulación jamás
      escribió ✓. Cerrado.
- [x] **P4.9 Métricas de calidad** — CORRIDA ÚNICA 30/12:
      · `npx tsc --noEmit` → **exit 0**;
      · `npm run build` → **exit 0** (rutas admin/cron/cita generadas);
      · `npm test` → **97/97 pass, 0 fail, 16.5 s** (mismo árbol, sólo md
      agregados desde entonces → evidencia reutilizada, sin repetir);
      · `npx tsc -p tsconfig.test.json` → exit 0 (corrido con T8);
      · lint: **N/A** — `npx lint` roto preexistente (Next 16 retiró
      `next lint`) y hoy no se creó código fuente nuevo (sólo markdown).
- [x] **P4.10 Informe** — **COMPLETADO 30/12**: `docs/fase4-verificacion.md`
      con estado COMPLETADO/PENDIENTE/NO VERIFICABLE por requisito, cumplimiento
      de reglas duras, hallazgos y próximos pasos.

## Evidencias reutilizadas (NO repetir)

- Fase 1: 97/97 + tsc/build de Edge.
- Fase 2: HMAC 200 / firma inválida 401 / GET 405 en producción.
- T5: cron `succeeded` + pg_net→Edge 200 + modo recuperación (2 pendientes, 0 enviados).
- T6: runs 12:15–12:45 `0 rows` (guardia activa); sin HTTP de recordatorios.
- T4: `ventana.ts`/`recordatorios.ts` — **commit `f01b969` hecho por el usuario**.
- Zona: `America/Havana` (última verificada, `docs/fase3-verificacion-t9.md`).
- Jobs: jobid 1/2/3 activos, sin duplicados (mismo doc).

## Evidencia local nueva (P4.1)

- `.env.local`: `EMAIL_SEND_ENABLED=false` ✓; nombres presentes (valores NO impresos):
  `NOTIF_HMAC_SECRET`, `HUELLAVET_SERVICE_ROLE_KEY`, `RESEND_API_KEY`,
  `BUSINESS_TIME_ZONE`, `CRON_SECRET`, `SUPABASE_ACCESS_TOKEN`.
- `vercel.json`: schedule `*/15 * * * *` → `/api/cron/notificaciones` (bearer
  `CRON_SECRET`, verificado en `route.ts`).
- Netlify: `netlify/functions/procesar-notificaciones.mts` con
  `config = { schedule: '*/5 * * * *' }` en el código; **no hay schedule en
  `netlify.toml`** (config de UI, no verificable sin token).
- Edge: `supabase/functions/procesar-notificaciones/{index.ts,hmac.ts}` presentes;
  despliegue activo evidenciado por el 200 de T5 (12:00 UTC hoy).
- Git: árbol limpio; HEAD `f01b969`.

## Pendientes / limitaciones conocidas

- ~~**T8 nunca se ejecutó**~~ → **EJECUTADO 30/12** (ver P4.7): clasificación
  en vivo probada; aceptación `ok:true` pendiente de dominio verificado.
- Fase 3 abierta por tiempo: firing T6 (28/12 12:00 UTC), run T7 (28/12 03:30),
  re-entrada T3 (<24 h desde 26/12 15:47 UTC).
- Netlify/Vercel *dashboard* no verificables sin token → NO VERIFICABLE desde aquí.
- `npx lint` roto preexistente (Next 16 retiró `next lint`) → no aplicable.

## Fuera de P4.x (pedido del usuario, 30/12)

- [x] **Kit de integración de dominio** — `integracion-dominio/README.md`
      (checklist cuando llegue el dominio) + `integracion-dominio/variables.md`
      (tabla de variables guía con placeholder `TUDOMINIO`: qué cambia, qué no,
      registros DNS de Resend, rollback).
- [x] **Doc del flujo de correo** — `docs/flujo-correos.md`: los **6 tipos**
      verificados en `contract.ts:7-14` (solicitud_recibida, aviso_admin,
      confirmacion, modificacion, cancelacion, recordatorio), flujo
      end-to-end, estados/claims, respuestas (HTTP 200/401/405, informe,
      ResultadoEnvio, clasificación Resend) y variables de `config.ts`.

## Estado

**FASE 4 COMPLETA (P4.1–P4.10, 30/12).** Informe en
`docs/fase4-verificacion.md`. Pendientes fuera de fase: T8 aceptación
(dominio), test claim vencido (P4.4), Fase 5 (corte Netlify/Vercel),
activación de envíos.
