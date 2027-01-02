# Flujo de los correos — tipos, respuestas y variables

> Contrato vivo de `src/lib/email/`. Fuentes: `contract.ts`, `templates/`,
> `config.ts`, `providers/resend.ts`, `reservas.ts`.

## 1. Los 6 tipos de correo

`TIPOS_NOTIFICACION` (`contract.ts:7-14`) — un tipo desconocido nunca lanza:
se convierte en error permanente de la fila (`TIPO_DESCONOCIDO`).

| # | `tipo` | Plantilla | Cuándo se dispara | Requisito especial |
|---|---|---|---|---|
| 1 | `solicitud_recibida` | `templates/solicitud.ts` | el cliente envía una solicitud de cita | — |
| 2 | `aviso_admin` | `templates/aviso.ts` | avisos de configuración hacia el admin | — |
| 3 | `confirmacion` | `templates/estado.ts` | la cita queda confirmada | — |
| 4 | `modificacion` | `templates/estado.ts` | propuesta de reprogramación | exige `enlaceAceptacion` firmado con `CITA_ACEPTACION_SECRET`; sin enlace → error permanente `PROPUESTA_NO_DISPONIBLE` |
| 5 | `cancelacion` | `templates/estado.ts` | la cita se cancela | muestra `motivo_cancelacion` |
| 6 | `recordatorio` | `templates/recordatorio.ts` | día anterior a la cita (ventana calculada en la zona del admin) | cita en estado `confirmada`; dedup por `event_key` |

Selección: `renderizarNotificacion(tipo, cita, extras)` en
`templates/index.ts` — devuelve `ResultadoLectura`, jamás excepciones.

## 2. Flujo end-to-end

```
INSERT en notificaciones
  → trigger trg_notificaciones_despertar (wrapper pgc_notificacion_al_insertar)
  → pgc_notificacion_despertar firma HMAC (id:ts:mode) con Vault
  → pg_net → Edge procesar-notificaciones (modo = evento | recuperacion | recordatorios)

Dentro de la Edge / worker:
  listarPendientes (estado=pendiente, intentos<max, claim null/vencido, ≤6)
  → reclamarFila (UPDATE condicional: un solo ganador)
  → preparar (gates: destinatario, payload, estado vigente de la cita)
  → renderizarNotificacion (plantilla por tipo)
  → proveedor enviar (Resend, cabecera Idempotency-Key = event_key)
  → cierre: enviada | pendiente con backoff | error permanente
```

Entradas alternativas: **cron de recuperación** (1/hora, `0 * * * *` UTC) y
**cron de recordatorios** (`*/15` con guardia 07:00 zona admin → Edge en modo
`recordatorios`, que calcula el día siguiente con `ventana.ts`).

## 3. Estados de la fila

`ESTADOS_NOTIFICACION` (`contract.ts:22`): `pendiente` → `enviada` | `error`.

- **claim**: `claim_until` futuro = reclamada; `null` o vencida = libre
  (`condicionClaim`, `reservas.ts:26-28`).
- **intentos**: se incrementan **en el claim**; `attempt_timestamps` y
  `last_attempt_at` quedan registrados.
- **agotadas** (`intentos >= max`): las lista `listarAgotadas` y en modo
  envío las cierra a `error` (`cerrarAgotadas`) — nunca quedan invisibles.
- **deduplicación**: `event_key` única + `ON CONFLICT DO NOTHING` (creación)
  e `Idempotency-Key` en el envío (reintentos).

## 4. Respuestas

### HTTP de la Edge (verificado en Fase 2/T5)

| Caso | Código | Cuerpo |
|---|---|---|
| firma válida | `200` | `{"ok":true,"modo":<modo>,"informe":{…}}` (en `recordatorios`: clave `recordatorios` con `modo/candidatas/generados/motivos`) |
| firma inválida / caducada | `401` | rechazo |
| `GET` | `405` | rechazo |

### Informe del worker (claves citadas por los tests)

`modo` (`simulacion` | `envio`), `pendientes`, `procesadas`, `enviadas`,
`reintentos`, `fallos`, `agotadas`, `borradores` (sólo simulación).

### ResultadoEnvio (`contract.ts:85-87`)

```ts
{ ok: true; providerMessageId: string | null }
{ ok: false; reintentable: boolean; motivo: string; statusCode: number | null }
```

`reintentable=true` → sigue `pendiente` con backoff; `false` → `error`.

### Clasificación de errores Resend (`providers/resend.ts`)

| Error | ¿Reintentable? |
|---|---|
| cuota mensual (`monthly quota`) | ❌ no (permanente) |
| cuota diaria / límite de tasa | ✅ sí |
| `429` o `5xx` | ✅ sí |
| red / timeout / SDK (`statusCode = null`) | ✅ sí |
| resto (4xx, datos inválidos) | ❌ no |

## 5. Variables que gobiernan el envío (`config.ts`)

| Variable | Efecto |
|---|---|
| `EMAIL_SEND_ENABLED` | ≠ `true` ⇒ **simulación**: se lee y renderiza, cero escrituras/correos |
| `EMAIL_SEND_AFTER` | corte inferior de `created_at`; sin fecha válida no se envía nada (protege el histórico) |
| `EMAIL_PROVIDER` / `RESEND_API_KEY` | sólo `resend` soportado; sin clave ⇒ bloqueo en modo envío |
| `EMAIL_FROM` / `EMAIL_REPLY_TO` | remitente; `from` debe ser dirección válida |
| `SITE_URL` | base de los enlaces (aceptación) |
| `BUSINESS_TIME_ZONE` | zona IANA del negocio; inválida ⇒ bloqueo/aviso |
| `EMAIL_MAX_INTENTOS` | 1–3 (default 3, alineado con el CHECK) |
| `EMAIL_RETRASO_MS` | base del claim/backoff (default 300000 ms) |
| `CITA_ACEPTACION_SECRET` | firma del enlace de `modificacion` |

Orden de gates: configuración **antes** de consultar la base (C8); en
simulación los problemas son `avisos`, en envío bloquean antes de tocar
`notificaciones`.

## 6. Modos de operación

- **Simulación** (actual, `EMAIL_SEND_ENABLED=false`): informe con
  `borradores`, cero UPDATE de notificaciones, cero envíos.
- **Envío** (tras activación con dominio): claim → envío → cierre; un fallo
  de correo jamás afecta la cita ni a otros tipos de notificación.
