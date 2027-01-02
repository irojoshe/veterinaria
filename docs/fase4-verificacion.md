# Fase 4 — Informe de validación integral

**Fecha:** 30/12/2026 · **Alcance:** migración Notificaciones → Supabase,
sin rediseñar nada. **Método:** una tarea a la vez con espera de revisión,
evidencia reutilizada sin repetir, cero rediseños.

## Resumen por requisito

| # | Requisito | Estado | Evidencia clave |
|---|---|---|---|
| P4.1 | Estado final de la migración | **COMPLETADO** | Trigger + 2 funciones ✓; jobs 1/2/3 `succeeded` ✓; estados auditados por SQL del usuario |
| P4.2 | Seguridad HMAC | **COMPLETADO** | Código + 6 tests unitarios + producción Fase 2 (200/401/405) reutilizados; sin operaciones nuevas |
| P4.3 | Los tres modos | **COMPLETADO** (1 subítem NO VERIFICABLE) | `evento` ✓ tests; `recuperacion` ✓ T5; `recordatorios` ✓ firing 11:00 UTC = 07:00 Havana real. **NO VERIFICABLE:** HTTP de `recordatorios` (histórico fuera de `net._http_response`) |
| P4.4 | Claims y concurrencia | **COMPLETADO** (1 gap menor) | `reclamarFila` UPDATE condicional, un solo ganador ✓; tests reutilizados. **Gap:** sin test de claim vencido → recuperable |
| P4.5 | Backoff, intentos, recuperación | **COMPLETADO** | Backoff `base × 2^min(n−1,8)`; máx 3 alineado al CHECK; agotadas → `error`; **recuperación real**: timeouts pg_net 14/15/17 → 200 en 16/18/19 |
| P4.6 | Idempotencia y deduplicación | **COMPLETADO** | `Idempotency-Key` = `event_key` (código + tests); recordatorios con doble capa; RPC `_cita_insertar_notificacion` verificada con `ON CONFLICT (event_key) DO NOTHING` (SQL del usuario); sin inserts de prueba |
| P4.7 | Aislamiento de errores de correo | **COMPLETADO** (1 subítem PENDIENTE) | Clasificación Resend probada **en vivo** (403 → definitivo); aislamiento por `try/catch` por fila (`envio.ts:51-134`); T8 ejecutado. **PENDIENTE:** aceptación `ok:true` de T8 (dominio sin verificar) |
| P4.8 | Simulación y protección | **COMPLETADO** | Flag off ✓; cero escrituras (`simulacion.ts`); Edge/Netlify/Vercel → mismo worker en simulación; logs sin valores secretos ✓; Netlify/Vercel intactos (git) ✓; filas `enviada`/`error` explicadas = **datos legacy SMTP** (21/11) |
| P4.9 | Métricas de calidad | **COMPLETADO** | `tsc --noEmit` ✅ · `build` ✅ · `97/97 tests` ✅ · lint N/A (Next 16 retiró `next lint`; sin código nuevo hoy) |
| P4.10 | Este informe | **COMPLETADO** | — |

## Reglas duras del brief — cumplimiento

| Regla | Estado |
|---|---|
| Una auditoría consolidada por consulta | ✅ SQL entregados por bloques (P4.1, P4.6, P4.8) |
| Sin polling / notificaciones artificiales | ✅ |
| Sin tocar citas / claims / RLS | ✅ sólo lectura de código y tests |
| `EMAIL_SEND_ENABLED=false` | ✅ verificado pre/post |
| Netlify y Vercel intactos | ✅ `git status`: cero modificaciones |
| Sin commits/pushes sin permiso | ✅ árbol con sólo archivos nuevos sin trackear |
| Una tarea a la vez + espera entre tareas | ✅ |
| Sin envíos reales repetidos | ✅ T8 ejecutado una vez; pruebas controladas: 0 entregas |

## Hallazgos relevantes

1. **Timeouts intermitentes de pg_net** (30/12, 5 s): 3 de 6 corridas
   horarias — recuperación automática en la corrida siguiente. Riesgo bajo;
   vigilado.
2. **Dominio `huellavet.com` sin verificar en Resend** — bloquea la
   aceptación de T8 y cualquier envío real. Kit de integración listo en
   `integracion-dominio/`.
3. **Filas legacy SMTP** (3, `event_key = legacy:…`) conviven con las 5 del
   sistema nuevo; inofensivas (no son `pendiente`, jamás las lista el worker).
4. **`next lint` roto preexistente** (Next 16) — métrica lint no aplicable.

## NO VERIFICABLE (desde este entorno)

- Respuesta HTTP del modo `recordatorios` (histórico fuera de
  `net._http_response`; alternativa: logs de la Edge en el Dashboard).
- Dashboards de Netlify/Vercel (schedules de UI) sin token.
- Ventana horaria con test unitario (código `ventana.ts` revisado, sin test).

## PENDIENTE (próximos pasos, fuera de Fase 4)

1. Verificar `huellavet.com` en Resend → re-ejecutar T8 (aceptación) y
   `npm run test:resend`.
2. Decisión: añadir test de claim vencido (gap P4.4).
3. Fase 5: corte autorizado de Netlify/Vercel (con permiso expreso).
4. Activación de envíos (`EMAIL_SEND_ENABLED` + `EMAIL_SEND_AFTER`) — decisión
   del usuario.
