# ODD — Fase 5: Integración, independencia y validación final

**Plan autoritativo:** "# HuellaVet — Fases 4 y 5" + condiciones del usuario (2026-12-12).
**Ruta:** inline, sin delegación.
**Control point final:** informe de Fase 5 + PARADA; autorización independiente para deploy/activación.

## Objetivo
Integrar Push sólo con el evento `aviso_admin` de citas nuevas, garantizar
independencia correo/Push, validar el procesador Vercel, documentar el corte
de Netlify y entregar el informe final de ambas fases.

## Condiciones del usuario (obligatorias)
1. Push únicamente al crear cita nueva y generar `aviso_admin`.
2. Sin Push en solicitudes duplicadas.
3. Sin datos personales en el payload de la notificación.
4. Fallo de Push nunca impide guardar la cita ni afecta el correo.
5. No modificar RPC verificadas, estructura `notificaciones` ni reglas de citas.
6. Netlify activo hasta completar la validación de la migración.
7. Sin envíos reales, deploy ni modificación de producción.
8. Aprobar Fase 5 ≠ autorizar deploy/activación de servicios reales.

## Alcance autorizado
- Auditar/ajustar el hook de Push en `citas-solicitud.ts` (sólo rama `cita_id`).
- Verificar payload: título/mensaje/url sin datos personales.
- Tests de independencia y fallos (tabla del plan §6).
- Validar comportamiento del procesador de correo (criterios §5) con evidencia.
- Procedimiento documentado de desactivación del procesador Netlify (sin ejecutarlo).
- Actualizar `docs/arquitectura-push.md` y `docs/migracion-notificaciones-vercel.md`.
- Informe final Fases 4+5.

## Fuera de alcance
- Deploy, DNS, activación de flags reales, retirada de Netlify.
- Modificar RPC, tablas, RLS, plantillas de correo, PWA.
- Commits/push (el usuario los hace).

## Tareas
- [x] T1 Auditar integración actual en `citas-solicitud.ts` vs condiciones 1–4.
  - Hook sólo en rama `respuesta?.cita_id` (l.94–100); early-returns sin push:
    replay submission_key, PENDING_EMAIL, 23505+match, errores.
- [x] T2 Ajustar hook si hace falta (sólo `aviso_admin` + no-duplicado + gate).
  - Sin cambio de lógica (ya correcta); imports a relativos para testeabilidad;
    `crearPayloadAviso()` con texto exacto del plan en `aviso.ts`.
- [x] T3 Verificar payload de notificación (sin datos personales).
  - `tests/push/aviso-payload.test.ts` (2 tests: texto exacto, sin PII).
- [x] T4 Tests de independencia/fallos (escenarios §6 automatizables).
  - `tests/push/integracion-citas.test.ts` (7 tests) + helper `tests/helpers/citas-mocks.ts`.
  - Suite total: **66/66**.
- [x] T5 Revisión §5 del procesador de correo (evidencia de lo ya construido).
  - Tabla de criterios en `docs/migracion-notificaciones-vercel.md` (claim,
    event_key, backoff, PRESUPUESTO_MS, EMAIL_SEND_AFTER, CRON_SECRET, etc.).
  - Simulación read-only: 0 escrituras, 0 envíos.
- [x] T6 Procedimiento de desactivación Netlify documentado (sin ejecutar).
  - Sección en `docs/migracion-notificaciones-vercel.md` (3 pasos reversibles).
- [x] T7 Actualizar docs de arquitectura y migración.
  - `docs/arquitectura-push.md`: payload exacto + tests Fase 5.
- [x] T8 Verificación completa (tsc/test/build) + informe final + PARADA.
  - tsc 0 errores · 66/66 · build OK · todos los archivos ≤150 líneas.

## Acceptance
- Integración sólo en `aviso_admin` de citas nuevas; sin datos personales;
  fallos aislados; suite verde; docs actualizados; sin deploy ni envíos reales.

## Evidencia / progreso
- 2026-12-12: Fase 5 completa. TSC OK · npm test 66/66 · build OK.
- Archivos nuevos/modificados: aviso.ts (83), citas-solicitud.ts (148),
  aviso-payload.test.ts (43), integracion-citas.test.ts (146),
  citas-mocks.ts (112), next-headers-stub.cjs (18), register.cjs (19),
  docs arquitectura+migración.
- Sin commits, sin deploy, sin envíos reales, Netlify intacto.
- Gap teórico documentado: fuente de `crear_cita_publica` no está en el repo
  (si devolviera cita_id en replay, Push dispararía — verificar en staging).
- Pendiente: informe final entregado; PARADA a la espera de autorización
  independiente para deploy/activación/corte Netlify.
