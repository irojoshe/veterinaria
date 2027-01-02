# Auditoría de la integración Netlify — HuellaVet

> **Fecha:** 01/01/2027 · **Tipo:** auditoría exclusivamente de lectura (sin
> modificaciones, sin SQL, sin HTTP, sin despliegues, sin commits).
> **Contexto:** Fase 5 P5.1–P5.4 completadas; arquitectura activa =
> `PostgreSQL → trigger → pg_net → Edge Function procesar-notificaciones →
> procesador → Resend`, con 3 jobs en Supabase y timeout pg_net en 10 s
> verificado con HTTP 200 natural. `EMAIL_SEND_ENABLED=false` (simulación).

---

## 1. Resumen ejecutivo

- En el repositorio, la integración Netlify consta de **4 artefactos**:
  `netlify.toml`, `netlify/functions/procesar-notificaciones.mts`,
  `scripts/detect-secret-leakage.mjs` y la dependencia dev
  `@netlify/functions` (que **nadie importa**).
- El handler es un **wrapper de 44 líneas** sobre el mismo worker que usan
  Vercel y Supabase: no contiene lógica propia de Supabase, claims ni Resend.
- **Ninguna variable de entorno es exclusiva por nombre de Netlify**: toda la
  cadena lee nombres compartidos con Vercel/local (y `NOTIF_HMAC_SECRET` es
  de la Edge en Supabase, no de Netlify).
- **No hay ninguna dependencia de HuellaVet hacia Netlify**: nada en
  Supabase, Vercel, Resend ni el PWA apunta a Netlify. Retirarlo no rompe la
  arquitectura actual.
- Lo que **no se puede saber desde el código**: si existe un sitio desplegado
  con el schedule `*/5` vivo (los archivos locales ≠ servicio desplegado). El
  404 de la URL antigua y la ausencia del proyecto en tu cuenta sugieren que
  el sitio ya no existe o está en otra cuenta, pero **no es verificable sin
  acceso al dashboard**.
- **Riesgo residual:** una cuenta inaccesible que pudo guardar secretos
  compartidos (`RESEND_API_KEY`, service role, `CITA_ACEPTACION_SECRET`).
  Aislamiento posible sin la cuenta: rotación de secretos (ver §7).

---

## 2. Archivos exclusivos de Netlify

| Archivo | Qué es | Estado |
|---|---|---|
| `netlify.toml` | Build (`npm run build`, publish `.next`, `NODE_VERSION=22`) + `[functions] directory`. **No contiene el schedule.** | Exclusivo — obsoleto al retirar |
| `netlify/functions/procesar-notificaciones.mts` | Handler con `export const config = { schedule: '*/5 * * * *' }` (línea 18) | Exclusivo — obsoleto al retirar |
| `scripts/detect-secret-leakage.mjs` | Diagnóstico de filtración de secretos para el build de Netlify (escanea `.next` y `netlify` contra `RESEND_API_KEY`, `CITA_ACEPTACION_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `IMAGEKIT_PRIVATE_KEY`) | Exclusivo — **huérfano**: no lo invoca `package.json` ni `netlify.toml` |
| `package.json:33` → `@netlify/functions@^6.1.2` (devDependency) | Tipos/utilidades Netlify | Exclusivo — **sin ningún import** en `src/`, `netlify/`, `scripts/` ni `tests/` |
| `tsconfig.test.json:23` → `"netlify/functions/**/*.mts"` | Compila el handler en el build de tests | Exclusivo — actualizar al retirar |

**Nota:** `@netlify/plugin-nextjs` **no está en el repo** — lo instala la
propia plataforma Netlify (comentario de `netlify.toml:3-4`), vive sólo en la
configuración del sitio desplegado.

## 3. Archivos compartidos (conservar — los usa Vercel/Supabase/local)

| Archivo | Uso compartido |
|---|---|
| `src/lib/email/**` (`worker.ts`, `config.ts`, `dispatcher.ts`, `recordatorios.ts`, …) | El worker compartido: Vercel route, handler Netlify y (vía Edge) Supabase |
| `src/lib/supabase/node.ts` | Cliente servidor compartido (Vercel/local/Netlify) — comentario línea 7 y 23 mencionan Netlify |
| `src/app/api/cron/notificaciones/route.ts` | Route de Vercel (`*/15`); su doc-comment (línea 10) menciona Netlify |
| `.env.local` / variables de Vercel y del dashboard | Todas las vars de la cadena son compartidas (ver §4) |
| `docs/migracion-notificaciones-vercel.md` | Procedimiento previo de desactivación (líneas 84-112) — **contiene un detalle obsoleto**: dice retirar el schedule "en `netlify.toml`", pero el schedule vive en el `.mts` |
| Comentarios en `worker.ts:6,21`, `ventana.ts:6`, `enlace.ts:19`, `dispatcher.ts:41`, `node.ts:7,12,23`, `tests/email/clave-servicio.test.ts:36` | Menciones cosméticas de Netlify — actualizar en la limpieza, no afectan ejecución |

## 4. Variables de entorno (sólo nombres, nunca valores)

### 4.1 Lecturadas por la cadena del handler Netlify (todas compartidas)

| Nombre | ¿Quién más la usa? |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Vercel, local |
| `HUELLAVET_SERVICE_ROLE_KEY` (alias de respaldo `SUPABASE_SERVICE_ROLE_KEY`) | Vercel, local — el alias es el nombre "tradicional" que exponen Netlify y local (`node.ts:23`) |
| `EMAIL_PROVIDER` | Vercel (mismo worker), local |
| `EMAIL_SEND_ENABLED` | Vercel (mismo worker), local |
| `EMAIL_SEND_AFTER` | Vercel (mismo worker), local |
| `EMAIL_FROM` | Vercel (mismo worker), local |
| `EMAIL_REPLY_TO` | Vercel (mismo worker), local |
| `RESEND_API_KEY` | Vercel, local (Resend es el emisor) |
| `BUSINESS_TIME_ZONE` | Vercel (mismo worker), local |
| `CITA_ACEPTACION_SECRET` | Vercel (firma de enlaces de aceptación, `config.ts:131`) |

**Variables exclusivas de Netlify por nombre: NINGUNA.** Netlify sólo
tendría *copias propias* de nombres compartidos — y ese inventario sólo es
verificable en su dashboard (inaccesible).

### 4.2 NO usadas por Netlify (conservar en sus componentes)

| Nombre | Componente |
|---|---|
| `CRON_SECRET` | Route de Vercel (autenticación del cron) |
| `NOTIF_HMAC_SECRET` | Edge Function en Supabase (`supabase/functions/procesar-notificaciones/index.ts:68`) — la cadena Supabase usa además los secretos del Vault (`huellavet_hmac_secret`, `huellavet_edge_base_url`) |
| `SUPABASE_ACCESS_TOKEN` | Uso administrativo local |
| `NEXT_PUBLIC_IMAGEKIT_*`, `IMAGEKIT_PRIVATE_KEY` | Subida de fotos |
| `NEXT_PUBLIC_VAPID_*`, `VAPID_*`, `PUSH_SEND_ENABLED` | Push PWA (flujo aparte) |
| `CLOUDFLARE_*` | Push/PWA |
| `SITE_URL` | Enlaces públicos |

## 5. Qué hace exactamente `procesar-notificaciones.mts`

Wrapper de 44 líneas, sin lógica propia:

1. `export const config = { schedule: '*/5 * * * *' }` → define la
   programación de Netlify (**único lugar donde el repo declara ese `*/5`**;
   `netlify.toml` sólo apunta el directorio de funciones).
2. `export default async function procesar()` llama a
   `ejecutarWorker()` (importado de `src/lib/email/worker`) — **el mismo
   worker de la route de Vercel**, por eso ambos crons tienen comportamiento
   idéntico (doc-comment líneas 6-9).
3. Registra el informe en los logs de Netlify (`console.log`, línea 35) y
   devuelve JSON 200/500. Las funciones programadas no entregan el cuerpo a
   nadie: el informe sólo era visible en los logs de Netlify.
4. **No** consulta Supabase directamente, ** no** gestiona claims, **no**
   llama a Resend: todo eso vive en `src/lib/email/**` (compartido). Con
   `EMAIL_SEND_ENABLED=false` es de sólo lectura: no reclama, no inserta, no
   envía (líneas 11-13).

## 6. Schedule `*/5`: qué dice el código vs qué exige el dashboard

**Desde el código sabemos:**
- La intención declarada: `*/5` en `netlify/functions/procesar-notificaciones.mts:18`.
- `netlify.toml` **no** contiene schedule (sólo build/functions).
- El deploy de Netlify se hacía desde el repo conectado → el sitio desplegado
  heredaría ese `*/5` **si el sitio sigue conectado y desplegado**.

**Sólo verificable en el Dashboard de Netlify (inaccesible hoy):**
- Si el sitio existe, su nombre/URL real, la cuenta (correo) propietaria.
- Si la función programada está habilitada o deshabilitada.
- Las variables y sus valores en el sitio.
- La última invocación real (para confirmar si sigue corriendo o no).

**Evidencia del usuario:** la URL antigua devuelve 404 y el proyecto no
aparece en la única cuenta accesible → **hipótesis: sitio eliminado o en otra
cuenta**, sin confirmar.

## 7. Respuestas a las preguntas de la auditoría

### ¿Netlify conserva una función real o sólo código de simulación?
**En el repo: sólo código.** Si el sitio sigue desplegado, la función
existe allí con su `*/5` — no se puede confirmar ni negar desde el código.
El 404 apunta a que ya no está publicada en esa URL, pero la única
confirmación fuente es el dashboard (o soporte de Netlify).

### ¿Sigue teniendo alguna dependencia necesaria para HuellaVet?
**No.** Es redundancia pura: el mismo trabajo lo ejecutan la Edge de Supabase
(pg_cron/pg_net) y la route de Vercel (`*/15`). Nada apunta a Netlify.

### ¿Podemos retirar Netlify sin afectar Supabase, Vercel ni Resend?
**Sí — la retirada es un corte lateral sin dependencias.** Supabase usa su
Vault y su Edge; Vercel usa `vercel.json` + `CRON_SECRET`; Resend sólo recibe
llamadas del worker compartido. Ningún flujo pasa por Netlify.

### ¿Qué variables o archivos podríamos retirar y cuáles conservar?
- **Retirar (con tu autorización, tras confirmar el aislamiento):**
  `netlify.toml`, `netlify/functions/`, `scripts/detect-secret-leakage.mjs`,
  devDependency `@netlify/functions`, línea `netlify/functions/**` de
  `tsconfig.test.json`, y las menciones cosméticas en comentarios/docs.
- **Conservar:** todo `src/lib/email/**`, `src/lib/supabase/node.ts`, la
  route de Vercel, `vercel.json`, la Edge + `supabase/functions/**`, y
  **todas** las variables de entorno (son compartidas; ninguna es exclusiva
  de Netlify).

### ¿Cómo aislar Netlify si no conseguimos recuperar la cuenta?
En orden de fortaleza:

1. **Búsqueda de la cuenta:** probar el restablecimiento de contraseña con
   tus correos candidatos (Netlify envía el mail de acceso), revisar
   notificaciones antiguas de Netlify en el correo, contraseñas guardadas en
   el navegador. Si aparece → dashboard → ver §6 → Disable del schedule
   (P5.5 clásico).
2. **Confirmar la baja del sitio:** si en ninguna cuenta aparece, tratar el
   sitio como dado de baja y abrir ticket a soporte de Netlify con el dominio
   antiguo para confirmación oficial (opcional).
3. **Aislamiento por rotación de secretos (si el sitio pudiese seguir vivo
   como zombi):** rotar `RESEND_API_KEY` (dashboard de Resend),
   `HUELLAVET_SERVICE_ROLE_KEY` (Supabase) y `CITA_ACEPTACION_SECRET`
   (valor nuevo compartido). Una invocación zombi fallaría al autenticar y
   no podría enviar ni escribir. **Costo:** hay que actualizar Vercel,
   `.env.local` y cualquier otro consumidor con los valores nuevos — es una
   operación con impacto que requiere autorización y coordinación, no forma
   parte de esta auditoría.
4. **Con los secretos rotados o el sitio confirmado fuera de servicio, el
   retiro del código (§7 anterior) es un paso de limpieza sin prisa.**

## 8. Propuesta mínima de retiro seguro (NO ejecutada)

| # | Paso | Responsable | Verificación |
|---|---|---|---|
| 1 | Recuperar la cuenta Netlify (búsqueda de correo) o confirmar que el sitio fue eliminado | Usuario | Dashboard accesible / confirmación |
| 2 | Si hay sitio: **Disable** de la función programada (conservar código) | Usuario | Sin invocaciones nuevas en ~15-30 min (logs) |
| 3 | Verificación espaciada: jobs `huellavet_*` activos, conteos 5/2/1, claims 0, Edge con 200 | Agente (SQL de sólo lectura) | Resultados idénticos al pre-corte |
| 4 | (Sólo si el sitio pudo seguir vivo) Rotación de secretos compartidos + actualización de Vercel/local | Usuario | Cron Vercel y Edge siguen en verde tras rotación |
| 5 | Limpieza de repo con tu commit: `netlify.toml`, `netlify/`, `detect-secret-leakage.mjs`, `@netlify/functions`, `tsconfig.test.json`, comentarios/docs | Agente propone / usuario commit | `tsc`, `npm test`, `next build` en verde |
| 6 | Actualizar `docs/migracion-notificaciones-vercel.md` (procedimiento obsoleto, §3) y este informe como evidencia de P5.5 | Agente | Doc coherente con la arquitectura final |

**Rollback:** en el paso 2 = re-Enable en el dashboard (segundos, sin
deploy); en el paso 5 = `git revert`.

## 9. Restricciones cumplidas

Sólo lectura: cero modificaciones de código/config (este informe es el único
archivo creado), cero SQL, cero peticiones HTTP, cero ejecución de
procesadores, cero despliegues, cero commits/pushes, cero delegación, cero
pruebas innecesarias.
