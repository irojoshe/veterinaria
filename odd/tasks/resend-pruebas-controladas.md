# Fase de pruebas controladas — Resend (6 tipos de correo)

## Objetivo

Validar los seis correos de HuellaVet mediante el adaptador Resend con una
ejecución manual, aislada y segura, conservando la arquitectura extensible
para incorporar otros proveedores posteriormente.

## Alcance autorizado

- `tests/resend/**` (harness manual) + script npm `test:resend`
- Comentario de documentación en `src/lib/email/providers/index.ts`
  (cómo se añade un segundo adaptador)
- Ejecución real contra Resend con destinatarios oficiales de prueba
- **NO** commitear (los commits los hace el usuario)
- **NO** G1, SQL ni modificación de Supabase
- **NO** Fase 2, worker Netlify, Vercel ni variables de producción
- `EMAIL_SEND_ENABLED` permanece `false` (verificación pre y post corrida)

## Arquitectura obligatoria

- Contrato común `ProveedorCorreo` y registry/factory intactos
- Resend único proveedor activo; sin SendPulse/Brevo
- Plantillas y procesador independientes del proveedor
- Resultados y errores de adaptadores normalizados (`ResultadoEnvio`)

## Restricciones de la prueba

- Datos completamente ficticios; destinatarios oficiales Resend:
  `delivered@resend.dev`, `bounced@resend.dev`, `complained@resend.dev`
- Llamar al adaptador DIRECTAMENTE: sin worker operativo, sin procesar
  `notificaciones` pendientes
- Prohibido: consultar/modificar citas reales, insertar/actualizar/cerrar
  filas de `notificaciones`, enviar a propietarios reales, exponer la API
  key, activar el procesamiento general
- Idempotencia única por prueba (`event_key` = `prueba-resend-<runId>-<tipo>`),
  nunca reutilizada con contenido distinto

## Checklist

- [x] T1 ODD creado + espejo Engram (antes de la primera escritura)
- [x] T2 Harness `tests/resend/corrida.ts` (<150 líneas, reutiliza fixtures)
- [x] T3 Doc de extensibilidad en `providers/index.ts` + script `test:resend`
- [x] T4 `tsc -p tsconfig.test.json` en verde; sin tocar `src/lib/email`
      salvo el comentario del T3
- [x] T5 Corrida real: 6 pruebas ejecutadas — todas llegaron al adaptador y
      retornaron error normalizado `RESEND_403 validation_error` (dominio
      `huellavet.com` sin verificar en Resend). Cero envíos entregados.
      RunId: `mxer4k6a`, idempotencias únicas `prueba-resend-mxer4k6a-<tipo>`.
      Post: `EMAIL_SEND_ENABLED=false` ✓, sin escrituras Supabase ✓.
- [x] T6 Informe entregado + PARADA

## Criterios de aceptación

- 6 mensajes enviados (o error registrado) a destinatarios de prueba
- Registro completo por mensaje; API key nunca impresa
- Cero escrituras en Supabase; cero contacto con datos reales
- `EMAIL_SEND_ENABLED=false` antes y después
- Informe entregado; detenerse sin iniciar Fase 2

## Ruta declarada

Inline (direct) — instrucción permanente del usuario de no delegar.

## Progreso

- [x] T1–T6 (T5 con resultado bloqueado externamente: dominio sin verificar)

## Resultado de la corrida (runId mxer4k6a)

Los 6 tipos renderizaron y llamaron al adaptador; Resend rechazó los 6 con
`403 validation_error: The huellavet.com domain is not verified`
(`reintentable=false`). Ningún id devuelto. Acción pendiente del usuario:
verificar `huellavet.com` en https://resend.com/domains y re-ejecutar
`npm run test:resend`.
