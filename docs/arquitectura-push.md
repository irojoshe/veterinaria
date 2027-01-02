# Arquitectura — Push de nueva solicitud de cita

Estado: Fases 4–5 completadas en código. `PUSH_SEND_ENABLED=false`
(simulación). Sin envíos reales, sin deploy; la integración local de Netlify
fue retirada del repo el 01/01/2027 (`docs/retirada-netlify.md`).

## Flujo

```
Formulario público → crearSolicitudCita (RPC)
  └─ sólo rama `respuesta.cita_id` (alta nueva)
       └─ await enviarAvisoNuevaSolicitud(citaId)   ← nunca lanza
            ├─ gate PUSH_SEND_ENABLED != true → 'simulado' (cero red)
            ├─ listarTodas() → Cloudflare KV (prefijo `sub:`)
            └─ por cada dispositivo: enviarPush → web-push (VAPID)
                 └─ 404/410 → DELETE de la clave en KV
```

El aviso es **best-effort**: un fallo de Push jamás rompe el alta de la cita.
El `await` (no fire-and-forget) evita que la ejecución se congele al
terminar la respuesta en serverless.

## Payload exacto (Fase 5, sin datos personales)

Generado por `crearPayloadAviso()` en `src/lib/push/aviso.ts`:

```json
{
  "titulo": "Nueva solicitud de cita",
  "cuerpo": "Tienes una nueva solicitud pendiente de revisar.",
  "url": "/admin/citas"
}
```

Sólo esas tres claves; sin nombre de propietario/mascota, email, teléfono,
motivo ni fecha. Cubierto por `tests/push/aviso-payload.test.ts`.

## Disparo e idempotencia (at-most-once)

- **Dispara** únicamente el alta nueva vía RPC (`cita_id` presente).
- **No disparan**: reintento con el mismo `submission_key`, conflicto `23505`,
  rechazo `PENDING_EMAIL`, y las ramas de error.
- **Sin marcadores en KV**: la consistencia eventual de KV convertiría un
  marcador en carrera (doble envío). La dedupe es estructural: una cita nueva
  real sólo puede nacer una vez por `submission_key`.
- Semántica declarada: **at-most-once, sin promesa de entrega exacta**. No hay
  cola ni reintento persistente (sin Queues, sin polling).

## Almacenamiento (Cloudflare KV)

- Clave: `sub:<user_id>:<sha256(endpoint)[0..32]>` (multi-admin,
  multi-dispositivo, sin colisiones por endpoint).
- Valor: `{ endpoint, keys: { p256dh, auth }, creada }` (JSON).
- Listado global con prefijo `sub:` para el envío; registros corruptos se
  ignoran; claves muertas (404/410 del servicio Push) se borran.
- REST API v4 con `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_KV_NAMESPACE_ID` +
  `CLOUDFLARE_API_TOKEN` (nunca en logs ni en respuestas).
- Free tier: 100 k lecturas/día, 1 k escrituras/borrados por día, 1 GB,
  1 escritura/s por clave — suficiente para el volumen de un panel veterinario.

## Envío

- `web-push` + claves VAPID (`NEXT_PUBLIC_VAPID_PUBLIC_KEY`,
  `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`).
- Payload **exacto** ver arriba (`crearPayloadAviso`) — sin datos personales.
- Gate `PUSH_SEND_ENABLED`: salvo que sea `true`, no hay red alguna.
- 404/410 → `borrar` · 429/5xx → `reintentar` (sólo contador; sin retry
  automático) · el resto → `error`. Nunca lanza.

## Interfaz (panel)

- Sección **«Notificaciones Push»** en `/admin/ajustes`, independiente del
  interruptor de instalación PWA y con permiso propio (fila `admins` +
  sesión, mismo patrón que `guardarPreferenciaPwa`).
- `public/sw.js`: sin handler de `fetch` (no intercepta ni cachea la app);
  sólo `push` y `notificationclick`, con `scope: '/admin'`.
- iPhone: requiere la app instalada (standalone); el componente muestra las
  instrucciones de «Añadir a la pantalla de inicio» antes de permitir activar.
- Cada dispositivo se activa/desactiva por separado.

## Archivos

| Archivo | Rol |
| --- | --- |
| `src/lib/push/claves.ts` | Claves KV estables por admin+endpoint |
| `src/lib/push/kv.ts` | REST de Cloudflare KV (sin SDK) |
| `src/lib/push/envio.ts` | web-push + VAPID + gate + mapeo de errores |
| `src/lib/push/suscripciones.ts` | Guardar/listar/borrar suscripciones |
| `src/lib/push/aviso.ts` | Orquestación del aviso (best-effort) |
| `src/app/.../ajustes/actions-push.ts` | Server actions (sesión+admins+Zod) |
| `src/app/.../_components/NotificacionesPush.tsx` | UI de activación |
| `public/sw.js` | Service worker del panel |
| `src/lib/services/citas-solicitud.ts` | Gancho tras alta nueva |

## Pruebas

- `tests/push/claves.test.ts` — estabilidad y unicidad de claves (hash de endpoint).
- `tests/push/push-gate.test.ts` — gate en `false` no toca KV/web-push; el
  informe sólo expone contadores; nunca propaga errores.
- `tests/push/kv-suscripciones.test.ts` — alta/baja con `fetch` stubbeado
  (PUT/DELETE, bearer, clave codificada), 404→null y 404 de borrado idempotente,
  500→lanza, y `listarTodas` omitiendo registros corruptos.
- `tests/push/envio.test.ts` — gate en `false` → `simulado` sin red; flag en
  `true` sin VAPID → `error` controlado sin red.
- `tests/push/estado.test.ts` (Fase 4) — máquina de estados de suscripción.
- `tests/push/sw.test.ts` (Fase 4) — handlers SW, registro único, scope.
- `tests/push/aviso-payload.test.ts` (Fase 5) — texto exacto sin PII.
- `tests/push/integracion-citas.test.ts` (Fase 5) — Push sólo en `cita_id`;
  sin push en duplicados/PENDING/23505/errores; fallo Push no rompe el alta.
- `tests/email/cron-route.test.ts` — auth de la route cron (401s).
