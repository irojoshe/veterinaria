# Kit de integración de dominio

Carpeta lista para el día en que consigamos el dominio definitivo. Hoy el
sistema funciona con valores provisionales; cuando llegue el dominio se sigue
esta lista y no hay que rediseñar nada.

## Flujo de integración (cuando llegue el dominio)

1. **Apuntar el dominio** — DNS en el registrador (A/AAAA o CNAME hacia el
   hosting actual).
2. **Verificar en Resend** — Resend → Domains → Add domain → copiar los
   registros que muestra el panel (SPF `TXT`, DKIM `CNAME`, DMARC `TXT`).
   Los valores exactos los genera Resend por dominio: **no inventarlos**.
3. **Actualizar variables** — seguir `variables.md`: `EMAIL_FROM`,
   `EMAIL_REPLY_TO` y `SITE_URL` en todos los entornos (`.env.local`,
   Netlify, Vercel, secrets de la Edge).
4. **Smoke test de Resend** — ejecutar `tests/aislada/envio-resend.ts`
   (destino fijo de prueba, NO clientes).
5. **Activar envíos (sólo con autorización)** — `EMAIL_SEND_ENABLED=true` +
   `EMAIL_SEND_AFTER=<fecha de activación>`. Mientras no se haga, todo sigue
   en simulación: cero correos a clientes.
6. **Verificar** — `npx tsc --noEmit` + `npm test` + revisar un correo de
   prueba real.
7. **Rollback** — volver a `EMAIL_SEND_ENABLED=false`; ninguna otra pieza
   cambia.

## Qué NO se toca con el dominio

- Secretos HMAC (`NOTIF_HMAC_SECRET`, Vault `huellavet_hmac_secret`),
  `HUELLAVET_SERVICE_ROLE_KEY`, `CRON_SECRET`.
- Los 3 jobs de pg_cron ni la Edge Function `procesar-notificaciones`.
- Netlify y Vercel siguen activos hasta la **Fase 5** (corte con autorización
  expresa y aparte).
- Lógica de citas, claims, deduplicación o RLS.

## Archivos

- `variables.md` — tabla variable por variable con valor guía.
- `../docs/flujo-correos.md` — flujo completo, los 6 tipos de correo,
  respuestas y variables del sistema.
