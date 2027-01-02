# Fase 5 — Corte definitivo de Netlify y Vercel

**Objetivo:** dejar Supabase (jobs + Edge Function) como único ejecutor del
worker de notificaciones, retirando la programación de Netlify y Vercel de
forma segura y con rollback.

**Reglas duras (brief):** esta fase NO se inicia sola; autorización expresa
antes del corte (P5.4); no modificar nada hasta entonces; conservar código
antiguo hasta confirmar estabilidad (P5.9); consultas consolidadas y
verificaciones espaciadas (sin polling); no eliminar servicios antes de
estabilidad; commits sólo con permiso del usuario.

**Ruta declarada:** inline — instrucción permanente del usuario de no delegar.

## Tareas

- [x] **P5.1 Auditoría previa al corte** — COMPLETADO 31/12 (código + live):
      · **Netlify**: `*/5 * * * *` en código (`procesar-notificaciones.mts:18`);
      sin schedule en `netlify.toml` → ON/OFF real = dashboard, NO VERIFICABLE
      sin token; única función del sitio ✓;
      · **Vercel**: `*/15` → `GET /api/cron/notificaciones` con `CRON_SECRET`
      (`vercel.json` + `route.ts`); único schedule del proyecto ✓;
      · **Edge**: código presente + invocación evidenciada (200 de 11:00);
      · **jobs live**: 3/3 activos sin duplicados; últimas corridas
      `succeeded`;
      · **llamantes de `ejecutarWorker`**: exactamente 2 externos + Edge → sin
      procesadores ocultos; solapamiento = redundancia segura por claims, no
      peligro;
      · **pg_net 24 h: 1 ok / 6 timeouts / 0 fallos de transporte** —
      clasificado como cold start intermitente (default timeout 5000 ms en
      los jobs, `fase3 doc:87`); la Edge probablemente sí corre (informe
      cegado en pg_net, verificable en Dashboard → Edge Logs → GATE P5.4);
      · procedimiento de corte previo reutilizado de
      `docs/migracion-notificaciones-vercel.md:84-107` (su paso 1 —Vercel
      ≥48 h como primario— queda obsoleto: ahora el primario es Supabase).
- [x] **P5.2 Inventario y protección de pendientes** — REGISTRADO 31/12
      (~14:30 UTC), sin alterar nada:
      · **Situación previa**: 5 `pendiente` / 2 `enviada` (legacy SMTP) /
      1 `error` (legacy SMTP); **claims vigentes: 0**; max_intentos 0 (sin
      agotadas); **query de lote en ejecución: vacío → ningún proceso en
      curso** ✓;
      · jobs 3/3 `succeeded` en las últimas corridas (job1 "1 row" = despierta
      Edge; job2 "0 rows" = guardia fuera de ventana);
      · comunicación pg_net→Edge: ver hallazgo en P5.1 (6 fallos/7 hoy);
      · sin registros alterados ni borrados.
- [x] **P5.3 Plan de corte y rollback** — PRESENTADO 31/12 (en el mensaje de
      entrega): qué se desactiva (Netlify `*/5` en dashboard; Vercel `*/15`
      vía `vercel.json` + deploy), código conservado (ambas funciones
      intactas), rollback (re-enable Netlify / re-agregar bloque vercel.json),
      comprobación de no-pérdida (snapshot de conteos + event_key sin
      duplicados + eventos nuevos generan fila), señales de rollback (evento
      sin fila, jobs failed consecutivos, duplicados, Edge caída). No
      ejecutado. Quedan 2 gates para P5.4: logs de Edge (invocaciones en
      horas con timeout) + decisión de mitigación A/B de pg_net.
- [ ] **P5.4 Autorización expresa** — presentar plan final y ESPERAR
      autorización. El cierre de Fase 4 no es permiso.
- [x] **P5.4 Autorización y cambio de timeout** — COMPLETADO 01/01:
      · gate de logs satisfecho (Edge ejecutó 04:00/05:00 con `ok:true`);
      · **SQL 5000→10000 APLICADO por el usuario** y verificado: firma igual,
      propietario `postgres`, SECURITY DEFINER, `search_path ""`, ACL
      `{postgres=X/postgres}`, jobs/trigger/Vault/HMAC/Edge intactos;
      · **primera corrida natural posterior: request 135, 15:00 UTC 01/01 →
      HTTP 200, `timed_out=false`, `error_msg=NULL`** = acuse recuperado;
      · criterio de 2 corridas: el usuario lo rebajó a 1 (razonado: un 200 no
      prueba ausencia estadística de futuros timeouts → queda cubierto por la
      monitorización de P5.7);
      · cola de pg_net vacía; sin otra ruta que explique los viejos timeouts
      de 5 s (132–134 fueron pre-cambio, descartados como evidencia).
- [~] **P5.5 Desactivar Netlify** — **AUTORIZADO 01/01 por el usuario**.
      Ejecución en el dashboard de Netlify por parte del usuario (sin token
      desde aquí): Disable de la programación `*/5` de
      `procesar-notificaciones`, conservando código y función. Aviso de hora
      de corte pendiente → verificación espaciada (~15 min: sin invocaciones
      nuevas + conteos 5/2/1 y claims 0 por SQL).
- [~] **P5.6 Desactivar Vercel** — bloque `schedules` retirado de
      `vercel.json` 01/01 (JSON válido, sólo queda `$schema`); route,
      código y `CRON_SECRET` intactos. **Pendiente: commit + deploy del
      usuario** → verificación post-deploy (Cron Jobs sin ejecuciones +
      conteos/Edge sin cambios).
- [ ] **P5.7 Monitorización** — cron Supabase, recuperaciones, pg_net → Edge,
      pendientes, claims, sin duplicados, sin pérdidas. Consolidado y
      espaciado, sin polling.
- [ ] **P5.8 Confirmar estabilidad** — Supabase único ejecutor procesando
      eventos/recuperaciones/recordatorios; incidencia crítica → rollback
      autorizado.
- [ ] **P5.9 Retirar infraestructura antigua** (tras estabilidad +
      autorización) — retirar programación, eliminar infraestructura Netlify
      obsoleta, limpiar config Vercel, documentar arquitectura definitiva.
- [ ] **P5.10 Métricas de la Fase 5** — cero notificaciones perdidas;
      cero duplicados confirmados; cero cron antiguos activos tras el corte;
      cero cron nuevos duplicados; claims/pendientes bajo control; Edge
      operativa; tsc 0 errores en cambios; tests 0 fallos; build si hay
      cambios; rollback documentado; ningún servicio antiguo eliminado antes
      de estabilidad.

## Evidencias reutilizadas (NO repetir)

- P4.1 (30/12): jobs 1/2/3 `succeeded` sin duplicados; Netlify `*/5` en
  código (`netlify/functions/procesar-notificaciones.mts`), sin schedule en
  `netlify.toml` (UI, NO VERIFICABLE sin token); Vercel `*/15` →
  `/api/cron/notificaciones` con `CRON_SECRET` (`vercel.json` + `route.ts`);
  Edge desplegada (200 de T5); árbol limpio.
- P4.8: los 3 triggers llaman al mismo `ejecutarWorker`; con flag off,
  simulación = cero escrituras.
- P4.7: aislamiento por claims (un solo ganador por fila).

## Estado

P5.1–P5.4 completados (timeout 10000 aplicado y verificado con 200 natural).
**Limpieza local de Netlify COMPLETADA 01/01** (autorización del usuario):
`netlify.toml`, `netlify/`, `detect-secret-leakage.mjs` eliminados;
`@netlify/functions` fuera de package/lock; `tsconfig.test.json` limpio;
comentarios/docs actualizados; verificación tsc 0 / tests 97-97 / build 0;
informe en `docs/retirada-netlify.md`. **P5.6 en curso**: bloque
`schedules` retirado de `vercel.json` (01/01) — falta commit + deploy del
usuario y verificación post-deploy. **Pendiente P5.5 remoto** (corte
Netlify cuando se recupere la cuenta).
