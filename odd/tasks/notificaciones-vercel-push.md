# ODD — Fase 2 unificada: correos en Vercel + Push en la PWA

## Objetivo

Migrar el procesador de correos de Netlify a Vercel Schedules (Hobby) y añadir
notificaciones Push al panel administrativo con `web-push` + VAPID + Cloudflare
KV, sin tocar las RPC, la tabla `notificaciones`, las plantillas ni la PWA
ya verificada.

## Alcance autorizado (plan "Fase 2 unificada")

- Part A: route handler con `CRON_SECRET` + `vercel.json` con Schedules
  (`path` target, `*/15 * * * *`), reutilizando `src/lib/email/`.
- Part B: módulos push (`src/lib/push/*`), `public/sw.js`, acciones y UI de
  suscripción en `/admin/ajustes`, disparo tras creación nueva de cita.
- Docs: `docs/migracion-notificaciones-vercel.md` y `docs/arquitectura-push.md`.
- Variables de entorno alineadas al plan (local); sin mostrar valores.

## Restricciones (obligatorias)

1. `EMAIL_SEND_ENABLED=false` y `PUSH_SEND_ENABLED=false` durante toda la fase.
2. NO retirar Netlify: `netlify/functions/` y `netlify.toml` quedan activos.
3. Sin commits, pushes, despliegues, DNS ni ejecución de SQL.
4. Máximo 150 líneas por archivo nuevo; sin `SELECT *`; sin consultas en bucles;
   `try/catch` en operaciones de BD; secretos sólo en servidor; sin secretos en
   logs; sin OneSignal/Firebase/Supabase para suscripciones; sin Queues, polling
   ni cron de Push.
5. Conservar los seis eventos, `event_key`, `EMAIL_SEND_AFTER`, zona horaria,
   reservas, reintentos y las correcciones C1–C9.
6. Push sólo cuando la RPC confirma creación NUEVA (rama `cita_id`), nunca en
   replay de `submission_key`, `23505` ni `PENDING_EMAIL`.
7. Web pública, login y `src/proxy.ts` intactos.
8. Ruta de ejecución: **inline directo** (el usuario prohibió delegar).

## Tareas

- [x] T0 — Doc ODD + espejo Engram
- [x] T1 — Env alineado al plan (renombres, `VAPID_SUBJECT`, `PUSH_SEND_ENABLED`,
      `CRON_SECRET`, `CLOUDFLARE_ACCOUNT_ID` vía API autorizada)
- [x] T2-A — `src/lib/email/worker.ts` (orquestación portada) + handler Netlify
      adelgazado (mismo comportamiento) + route `api/cron/notificaciones` con
      `CRON_SECRET` + `vercel.json` (schedule `*/15`, path target, GET)
- [x] T3-A — Pruebas: auth 401/200 con mock de Supabase + simulación sin
      escrituras/envíos + paridad de informe Netlify/route
- [x] T4-B — Instalar `web-push`/`@types/web-push` + módulos `src/lib/push/`
      (kv, envio, suscripciones, aviso) con gate `PUSH_SEND_ENABLED`
- [x] T5-B — `public/sw.js` (scope /admin, sin caché) + `actions-push.ts`
      (sesión+admin+Zod) + componente `NotificacionesPush` + sección en ajustes
- [x] T6-B — Disparo en `crearSolicitudCita` (sólo rama `respuesta.cita_id`,
      await no-lanzante)
- [x] T7 — Pruebas push (clave de suscripción, gate, auth de route) + glob del
      runner ampliado a `tests/push`
- [x] T8 — Docs: `docs/migracion-notificaciones-vercel.md` +
      `docs/arquitectura-push.md`
- [x] T9 — Verificación final: `tsc --noEmit`, `npm test`, `npm run build`,
      simulación del processor; informe y PARADA

## Criterios de aceptación

- `npx tsc --noEmit` → exit 0. ✓
- `npm test` → verde (existentes + nuevos tests push/cron). ✓ 50/50
- `npm run build` → OK con `ƒ /api/cron/notificaciones`. ✓
- Route sin `CRON_SECRET` → 401; con secret correcto → 200 e informe JSON. ✓
- Simulación con `EMAIL_SEND_ENABLED=false`: 0 escrituras, 0 envíos Resend. ✓
- Push con `PUSH_SEND_ENABLED=false`: 0 llamadas a web-push/KV (gate arriba). ✓
- Hook sólo en rama de creación nueva (cubierta por test de lógica). ✓
- Web pública y login sin cambios (grep de manifest/sw en público = 0). ✓
- Netlify intacto y sin tocar salvo adelgazado a worker compartido. ✓

## Progreso

- [x] T0–T9 — completados (2026-12-12), verificados antes del informe.

### Evidencia de verificación

- Ruta por tarea: **inline directo** — el usuario prohibió delegar ("no delegues
  nada hazlo tu").
- `npx tsc --noEmit` → exit 0.
- `npm test` → 50/50 (32 email + 4 claves + 3 gate aviso + 2 envio + 6 KV/
  suscripciones + 3 auth cron).
- `npm run build` → "Compiled successfully", ruta `ƒ /api/cron/notificaciones`.
- Corrida de simulación (`.env.local`, `EMAIL_SEND_ENABLED=false`): exit 0,
  modo simulación, 0 escrituras, 0 envíos.
- Invocación real de la route: sin cabecera → 401 · secreto incorrecto → 401 ·
  secreto correcto → 200 con informe en modo simulación (pendientes=1,
  borradores=1, enviadas=0).
- Gate de 150 líneas: máximo de archivo nuevo = 143 (`tests/push/kv-suscripciones.test.ts`);
  `NotificacionesPush.tsx` se dividió en hook + presentación (87) para cumplirlo.
- Sitio público: sin referencias a manifest/sw (grep = 0); `src/proxy.ts` sin
  cambios; web pública y login intactos.

### Decisiones registradas

- Schedules con **path target** + `CRON_SECRET` (no function target): el plan
  exige protección con `CRON_SECRET`, que sólo aplica a path targets; `*/15` es
  la cadencia máxima permitida en Hobby (jitter fijo de 15 min).
- Orquestación extraída a `src/lib/email/worker.ts` compartida por el handler
  Netlify (se mantiene activo) y por el route de Vercel: una sola implementación,
  sin drift durante la transición.
- Push se **await** dentro de `crearSolicitudCita` con captura total (nunca
  lanza): en serverless el fire-and-forget se congela con la respuesta; el await
  con `allSettled` da latencia acotada sin arriesgar la cita ya creada.
- Idempotencia Push: garantizada estructuralmente por las capas del service
  (submission_key/23505/PENDING); sin marcadores en KV (la consistencia
  eventual los haría race); se documenta "at-most-once, sin promesa de entrega
  exacta una vez".
- `react-dom/server` se carga con `createRequire` en `templates/base.ts`:
  Next 16 prohíbe ese import en la capa RSC (los route handlers viven ahí) y
  `serverExternalPackages` no evita el check del transform SWC. El render
  sigue siendo síncrono; el pipeline preparar/dispatcher y las pruebas no
  cambiaron.
- `web-push` se importa como namespace (`import * as webpush`): Turbopack
  rechaza el default import de ese paquete CJS (exportas estáticas, sin
  `export default`).
- La UI Push se separó en `useNotificacionesPush.ts` (142) +
  `NotificacionesPush.tsx` (87) para respetar el tope de 150 líneas por
  archivo nuevo.
