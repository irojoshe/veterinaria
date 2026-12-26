# ODD — Fase 4: Infraestructura propia de Push

**Plan autoritativo:** "# HuellaVet — Fases 4 y 5" (pegado por el usuario).
**Ruta elegida:** inline, sin delegación (instrucción explícita del usuario).
**Control point:** informe de Fase 4 y PARADA; la Fase 5 no empieza sin revisión.

## Objetivo
Completar y verificar la infraestructura de suscripciones Push (KV, acciones,
Service Worker, UI admin) exigida por la Fase 4, reutilizando lo construido en
la Fase 2 unificada y cerrando los huecos de prueba reales.

## Por qué
La Fase 2 unificada implementó la mayor parte de la Fase 4; el plan exige
auditoría previa, pruebas concretas (permisos, SW, bundle) y un informe con parada.

## Alcance autorizado
- Auditoría previa: proxy, layouts, registro SW, env (sólo nombres), web-push, runtime.
- Extraer la máquina de estados de permisos a función pura testeable.
- Tests: permisos denegados, alcance/contenido del SW, registro único.
- Verificación post-build de ausencia de credenciales en el bundle público.
- Informe de Fase 4.

## Fuera de alcance
- Fase 5 (pendiente del control point).
- `src/proxy.ts` (verificado: `/sw.js` no requiere excepción).
- Commits, push, deploy, retirada de Netlify, envíos reales.
- Modificar PWA existente, citas, correos o estructura Supabase.

## Tareas
- [x] T1 Auditoría previa — proxy.ts sólo protege `/admin/*` (sin cambios);
      único `serviceWorker.register` en el hook admin con scope `/admin`;
      manifest sólo en layout admin; `web-push@^4.0.0` + types instalados;
      9/9 variables presentes, flags `false`; runtime `nodejs` en la route cron.
- [x] T2 `estado-push.ts` (31 líneas: tipo `EstadoPush` + `estadoPushDesde`
      pura); hook consume la función (142→131 líneas), sin cambio de
      comportamiento; re-export del tipo para el componente.
- [x] T3 `tests/push/estado.test.ts` (22 líneas) — 4 tests: soporte,
      denied, default, granted.
- [x] T4 `tests/push/sw.test.ts` (45 líneas) — 3 tests: handlers
      push/notificationclick sin fetch/caches, registro único en el hook
      admin, scope `/admin`.
- [x] T5 Verificación: `npx tsc --noEmit` → 0 errores; `npm test` → 57/57;
      `npm run build` → exit 0; chequeo de bundle → 0 hallazgos
      (32 JS públicos, valores y nombres secretos ausentes).
- [x] T6 Informe Fase 4 entregado en esta sesión + PARADA en el control
      point; Fase 5 NO iniciada, pendiente de aprobación del usuario.

## Acceptance
- Suite completa verde (50 previos + 7 nuevos = 57/57), tsc sin errores,
  build ✓, chequeo de bundle con 0 hallazgos, sin envíos reales. ✅

## Evidencia / progreso (2026-12-12)
- T1: `proxy.ts` leído (88 líneas): sólo protege `/admin/*`, `/sw.js` pasa
  sin excepción → no se modifica. Único `serviceWorker.register` en el hook
  admin (`scope: '/admin'`); manifest sólo en layout admin; `web-push@^4.0.0`
  + `@types/web-push` instalados; 9/9 variables presentes, flags `false`;
  route cron con `runtime='nodejs'`.
- T2–T5: como arriba. Dependencias nuevas en Fase 4: **ninguna**.
- T6: informe de Fase 4 entregado; control point alcanzado; esperando
  autorización para Fase 5.
- Fuera de alcance respetado: sin commits/push/deploy, Netlify intacto,
  sin envíos reales, PWA/citas/correos sin cambios.
