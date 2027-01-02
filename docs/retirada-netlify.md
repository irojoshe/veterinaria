# Retirada de la integración local de Netlify — Fase 5

> **Fecha:** 01/01/2027 · **Autorización:** explícita del usuario para la
> limpieza local (auditoría previa en `docs/auditoria-netlify.md`).
> **Alcance:** exclusivamente el repositorio local. Sin SQL, sin llamadas
> HTTP, sin despliegues, sin commits, sin rotación de secretos.

## 1. Archivos eliminados

| Archivo | Motivo |
| --- | --- |
| `netlify.toml` | Configuración de build/functions exclusiva de Netlify |
| `netlify/functions/procesar-notificaciones.mts` | Handler `*/5` (wrapper del worker compartido) — sin imports activos |
| `scripts/detect-secret-leakage.mjs` | Diagnóstico de build de Netlify — verificado: cero consumidores |
| `node_modules/@netlify/` (directorio vacío) | Resto de la dependencia |

## 2. Dependencias retiradas

- **`@netlify/functions@^6.1.2`** (devDependency) — eliminada de
  `package.json` y `package-lock.json` vía `npm uninstall` (0 coincidencias
  en ambos). Verificado antes: **ningún archivo del repo la importaba**.
- **Referencia `"netlify/functions/**/*.mts"`** eliminada del `include` de
  `tsconfig.test.json`.

## 3. Archivos modificados (sólo comentarios/docs — cero lógica)

| Archivo | Cambio |
| --- | --- |
| `src/lib/email/worker.ts` | Doc-comments: presupuesto ya no se justifica con el corte de Netlify; el orquestador lo ejecuta la route de Vercel y la Edge reutiliza los módulos |
| `src/lib/email/ventana.ts` | Comentario: la razón de `Intl`/UTC ya no se atribuye a Netlify |
| `src/lib/email/enlace.ts` | Comentario: "no pueden entrar en Netlify Functions" → "handlers fuera de Next (route de Vercel y Edge)" |
| `src/lib/email/dispatcher.ts` | Comentario: filtro `undefined` = "Vercel/Edge" |
| `src/app/api/cron/notificaciones/route.ts` | Doc-comment: sin referencia al handler de Netlify |
| `src/lib/supabase/node.ts` | Doc-comments: usos fuera de Next = route de Vercel y Edge; alias `SUPABASE_SERVICE_ROLE_KEY` como respaldo del entorno local |
| `tests/email/clave-servicio.test.ts` | Sólo el **título** de un `it` ("Netlify y local" → "entorno local"); assertions intactas |
| `docs/migracion-notificaciones-vercel.md` | Estado actualizado (Netlify retirado 01/01/2027); tabla y procedimiento marcados como históricos |
| `docs/arquitectura-push.md` | Línea de estado actualizada |

## 4. Conservado (verificado intacto)

- `src/lib/email/**` — procesador compartido sin tocar (sólo comentarios).
- `src/lib/supabase/node.ts` — lógica intacta.
- `src/app/api/cron/notificaciones/route.ts` — lógica intacta.
- `vercel.json` — **sin cambios** (`*/15` → `/api/cron/notificaciones`).
- `supabase/functions/**` — **sin cambios** (Edge + HMAC).
- Jobs de Supabase, Vault, triggers: **sin ejecución de SQL** — intactos.
- Todas las variables de entorno y credenciales: **sin tocar ni rotar**.
- Claims, reintentos, idempotencia, lógica de citas: **sin tocar**.

## 5. Verificación (resultado observado)

| Comando | Resultado |
| --- | --- |
| `npx tsc --noEmit` | **exit 0** — sin errores |
| `npm test` (`tsc -p tsconfig.test.json` + node --test) | **97/97 pass, 0 fail** (modo simulación, cero envíos reales) |
| `npm run build` (Next 16) | **exit 0** — build completo |
| `grep -ri netlify` en `src/ tests/ scripts/ package.json tsconfig*.json vercel.json` | **0 coincidencias** |
| `grep -c @netlify` en `package.json` / `package-lock.json` / `node_modules` | **0 / 0 / 0** |
| `git status` | Sólo los archivos listados en §1–§3; `vercel.json`, `supabase/`, rutas y lógica sin cambios |
| Procesador único | Un solo orquestador: `src/lib/email/worker.ts`; la Edge importa los mismos módulos (`dispatcher`, `recordatorios`, `worker.ts`) — **sin lógica duplicada** |

## 6. Referencias a Netlify que permanecen (históricas, intencionales)

| Archivo | Naturaleza |
| --- | --- |
| `docs/auditoria-netlify.md` | Registro histórico de la auditoría (conservado a propósito) |
| `docs/migracion-notificaciones-vercel.md` | Documento histórico de la migración, con nota de retiro |
| `docs/fase3-zona-horaria-y-recuperacion.md` | Informe histórico de Fase 3 (describe el estado de entonces) |
| `docs/fase4-verificacion.md` | Informe histórico de Fase 4 (idem) |
| `docs/arquitectura-push.md` | Mención histórica en la línea de estado actualizada |
| `odd/tasks/*.md` | Bitácoras de tareas (registros, no código) |

Ninguna referencia en **código, configuración o tests**.

## 7. Limitación remota (no comprobable desde el repo)

**Eliminar Netlify del repositorio NO demuestra que una publicación antigua
haya desaparecido de los servidores de Netlify.** Queda sin verificar:

- Si el sitio desplegado sigue existiendo con su schedule `*/5` (la URL
  antigua devuelve 404 y el proyecto no aparece en la única cuenta accesible
  del usuario; la cuenta propietaria no se identificó).
- El inventario de variables de entorno copiadas en el dashboard de Netlify.

No se modificó ninguna cuenta, credencial ni servicio remoto. El aislamiento
opcional (rotación de secretos compartidos) queda documentado en
`docs/auditoria-netlify.md` §7 y **no fue ejecutado**.

## 8. Siguiente paso (no ejecutado)

- **P5.6 (Vercel)** — congelado hasta autorización expresa.
- Recuperación/confirmación de la cuenta de Netlify para el corte remoto
  (P5.5 remoto), según el procedimiento de la auditoría.
