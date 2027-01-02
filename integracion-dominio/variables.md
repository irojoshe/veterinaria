# Variables guía — integración con dominio

`TUDOMINIO` es placeholder del dominio cuando se consiga. El valor actual de
cada variable se consulta en su entorno (`.env.local`, panel de Netlify,
panel de Vercel, secrets de la Edge); aquí está el **valor guía** al que
hay que llegar.

Entornos: **Local** = `.env.local` · **Netlify** = env del sitio ·
**Vercel** = env del proyecto · **Edge** = secrets de la Function.

| Variable | Entornos | Valor guía con dominio | Cambia con el dominio |
|---|---|---|---|
| `EMAIL_FROM` | Local, Netlify, Vercel, Edge | `HuellaVet <notificaciones@TUDOMINIO.com>` | ✅ sí |
| `EMAIL_REPLY_TO` | Local, Netlify, Vercel, Edge | `soporte@TUDOMINIO.com` (opcional) | ✅ sí |
| `SITE_URL` | Local, Netlify, Vercel | `https://TUDOMINIO.com` | ✅ sí (afecta los enlaces de aceptación) |
| `EMAIL_PROVIDER` | Local, Netlify, Vercel, Edge | `resend` (único soportado) | ❌ no |
| `RESEND_API_KEY` | Local, Netlify, Vercel, Edge | la actual; exige dominio verificado en Resend | ❌ no |
| `EMAIL_SEND_ENABLED` | Local, Netlify, Vercel, Edge | `false` → `true` sólo al autorizar la activación | en la activación |
| `EMAIL_SEND_AFTER` | Local, Netlify, Vercel, Edge | fecha ISO de activación (bloquea el histórico) | en la activación |
| `EMAIL_MAX_INTENTOS` | Local, Netlify, Vercel, Edge | `3` (máx. del CHECK de la base) | ❌ no |
| `EMAIL_RETRASO_MS` | Local, Netlify, Vercel, Edge | `300000` (5 min; base del backoff) | ❌ no |
| `BUSINESS_TIME_ZONE` | Local, Netlify, Vercel, Edge | `America/Havana` | ❌ no (la zona la da el admin, no el dominio) |
| `CITA_ACEPTACION_SECRET` | Local, Netlify, Vercel | la actual | ❌ no |
| `NOTIF_HMAC_SECRET` | Edge (secret) | la actual (misma que Vault `huellavet_hmac_secret`) | ❌ no |
| `HUELLAVET_SERVICE_ROLE_KEY` | Edge (secret) | la actual | ❌ no |
| `CRON_SECRET` | Netlify, Vercel | la actual | ❌ no |

## Reglas DNS (se generan en Resend, no aquí)

Al agregar el dominio en Resend → Domains, el panel muestra los registros
exactos a crear en el DNS del registrador:

| Tipo | Nombre | Uso |
|---|---|---|
| `TXT` | SPF (include de Resend) | autoriza el envío |
| `CNAME` | selectors de DKIM (1–3) | firma de los mensajes |
| `TXT` | DMARC (`_dmarc`) | política de autenticación |

Copiar tal cual los valores del panel: cambian por dominio y selector.

## Notas

- Con `EMAIL_SEND_ENABLED=false` cualquier problema de configuración se
  reporta como **aviso** y no bloquea; en modo envío **bloquea** la corrida
  antes de tocar `notificaciones` (`config.ts`).
- La Edge Function y los jobs de pg_cron **no cambian** con el dominio.
- Antes de la Fase 5, Netlify (`*/5`) y Vercel (`*/15`) siguen ejecutando
  con sus mismas variables.
