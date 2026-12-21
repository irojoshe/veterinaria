# Arquitectura — PWA exclusiva del administrador (HuellaVet)

> Documento redactado **después** de la implementación y con las comprobaciones
> realmente ejecutadas. Etapa 2 autorizada expresamente por el usuario el
> 2026-12-09.

## 1. Objetivo y alcance

Permitir instalar HuellaVet como aplicación (PWA) **sólo** desde el panel
administrativo, sin app nativa y sin afectar al sitio público.

- **Dentro:** manifest estático, iconos, sección `/admin/ajustes` con interruptor
  de `admins.pwa_admin_habilitada` y bloque de instalación.
- **Fuera (no tocado):** auth, `src/proxy.ts`, RLS, tablas, RPC, sitio público,
  Topbar, Service Worker, push, offline, caché, dependencias nuevas, `globals.css`.

## 2. Arquitectura final y responsabilidades

```
public/huellavet-admin.webmanifest   → manifest (scope/start_url /admin)
public/icons/pwa-192.png, pwa-512.png → iconos desde el emblema de la marca
src/app/admin/(panel)/layout.tsx     → metadata.manifest + appleWebApp (SÓLO panel)
src/app/admin/(panel)/ajustes/
  page.tsx                           → Server Component: lee preferencia y compone la UI
  actions.ts                         → lectura/escritura en servidor (Zod + check admin)
  _components/InterruptorPwa.tsx     → interruptor cliente + gating del instalador
  _components/InstalarPwa.tsx        → beforeinstallprompt / iOS / ya-instalado
src/lib/types/index.ts               → interface AdminPreferencias
src/components/layout/AdminSidebar/
  navItems.tsx                       → entrada «Ajustes» (sidebar + menú móvil)
  AdminIcons.tsx                     → IconSettings
docs/arquitectura-pwa-admin.md       → este documento
```

## 3. Diagrama de flujo

```
Administrador entra en /admin/ajustes
        │
        ▼
page.tsx → getPreferenciaPwa() [servidor: sesión + SELECT columna única]
        │
        ▼
InterruptorPwa (estado = valor PERSISTIDO)
   ON ──click──▶ guardarPreferenciaPwa() [Zod → sesión → check admins → UPDATE]
   │                    │ ok  → estado = valor devuelto por la BD
   │                    │ err → estado se conserva + mensaje role="alert"
   ▼
{valor && <InstalarPwa/>}
        │
        ├─ Chromium con evento → botón «Instalar HuellaVet» → prompt() → userChoice
        ├─ Chromium sin evento → instrucciones del menú del navegador
        ├─ iOS/Safari → instrucciones Compartir → «Añadir a la pantalla de inicio»
        └─ display-mode: standalone → «ya está instalado»
```

## 4. Archivos creados

| Archivo | Líneas | Responsabilidad |
|---|---|---|
| `public/huellavet-admin.webmanifest` | 26 | Manifest con scope/start_url `/admin` |
| `public/icons/pwa-192.png` | binario | Icono 192 (sharp, desde el emblema) |
| `public/icons/pwa-512.png` | binario | Icono 512 (sharp, desde el emblema) |
| `src/app/admin/(panel)/ajustes/actions.ts` | 124 | Leer/escribir la preferencia en servidor |
| `src/app/admin/(panel)/ajustes/page.tsx` | 52 | Página server, encabezado y tarjeta |
| `.../ajustes/_components/InterruptorPwa.tsx` | 94 | Interruptor + gating del instalador |
| `.../ajustes/_components/InstalarPwa.tsx` | 113 | UX de instalación por plataforma |

## 5. Archivos modificados

| Archivo | Cambio | Líneas |
|---|---|---|
| `src/app/admin/(panel)/layout.tsx` | `metadata.manifest` + `appleWebApp` | 53 → 60 |
| `src/lib/types/index.ts` | `interface AdminPreferencias` | 150 → 158 |
| `src/components/layout/AdminSidebar/navItems.tsx` | Entrada «Ajustes» | 15 → 16 |
| `src/components/layout/AdminSidebar/AdminIcons.tsx` | `IconSettings` | 90 → 100 |

## 6. `admins.pwa_admin_habilitada`

- Se lee con `.select('pwa_admin_habilitada').eq('user_id', session.userId).maybeSingle()`
  (columna explícita; **sin SELECT ***).
- Se escribe con `.update({ pwa_admin_habilitada }).eq('user_id', session.userId)
  .select('pwa_admin_habilitada').maybeSingle()` — confirmación devuelta por la BD.
- La página sólo renderiza con `ok: true`; un error de lectura muestra tarjeta
  `role="alert"` en lugar de un valor inventado.
- Es preferencia **de cuenta** (una fila, compartida entre dispositivos), no de
  dispositivo: así lo indica el texto de la interfaz.

## 7. Protección de lectura y escritura

Todo en servidor (Server Actions):

1. `getSession()` → sin sesión ⇒ error (el layout ya redirige antes).
2. Re-consulta `FROM admins WHERE user_id = sesión` (patrón de `citas/actions.ts`:
   la `role` de sesión no se toma como prueba de permiso).
3. Zod valida que el input sea booleano.
4. Errores de BD con `try/catch` + `console.error` + mensaje legible; nunca se
   silencian.
5. La política RLS **`admins_actualiza_propio`** (creada por el usuario antes de
   esta etapa) acota el `UPDATE` a la fila propia con `user_id = auth.uid()`, y el
   `GRANT UPDATE` a `authenticated` fue verificado. **No se usó `service_role`.**

## 8. Decisiones y alternativas descartadas

| Decisión | Motivo | Descartado |
|---|---|---|
| Manifest estático en `public/` | La convención `app/manifest.ts` de Next está documentada **sólo en la raíz** de `app/`; enlazarlo desde raíz contaminaría al sitio público | `app/manifest.ts`, `app/admin/manifest.ts` |
| `metadata.manifest` en `(panel)/layout.tsx` | Heredado sólo por rutas del panel; login es ruta hermana y no lo recibe | Layout admin nuevo (`src/app/admin/layout.tsx`) |
| `scope`/`start_url` = `/admin` | El dashboard real es `/admin`; con `scope: "/admin/"` el `start_url` quedaría fuera de alcance o dependería de una redirección que **abriría el navegador del sistema** al instalar. El prefijo `/admin` cubre las 9 rutas existentes y **ninguna ruta conflictiva empieza por `/admin`** (verificado en `src/app`) | `scope: "/admin/"` |
| Lectura+escritura en `ajustes/actions.ts` | El patrón del repo es que la `actions.ts` de la sección posea el acceso a BD (`login/actions.ts`, `citas/actions.ts`) | `src/lib/services/admins.ts` separado |
| `InterruptorPwa` separado de `InstalarPwa` | Responsabilidades distintas (persistencia vs. APIs del navegador); fundidos superarían 150 líneas | Un solo componente de ~220 líneas |
| Sin `src/app/admin/layout.tsx` | El enlace va directo en el layout del panel | Layout intermedio |
| Sin `revalidatePath` | El layout del panel ya usa `force-dynamic` | Recacheos redundantes |

## 9. Service Worker: por qué NO en esta fase

- Chrome eliminó el requisito de SW con `fetch` handler para instalar desde el
  menú en **Chrome 108 (móvil) y 112 (escritorio)**; hoy `beforeinstallprompt`
  dispara con manifest válido y sin SW (fuentes: web.dev/install-criteria, blog
  de Chrome, MDN).
- Safari/iOS nunca exigió SW.
- El panel necesita red para operar; cachear datos administrativos está prohibido
  por el Quality Gate de esta función.
- `next-pwa` no se instaló. El SW queda para la fase futura de **Web Push**.

## 10. Cómo se limita a `/admin/`

- `scope: "/admin"` y `start_url: "/admin"` en el manifest.
- `<link rel="manifest">` sólo se inyecta desde `(panel)/layout.tsx`; las páginas
  públicas y `/admin/login` no lo llevan.
- La ruta del manifest es `/huellavet-admin.webmanifest` (raíz, **no** bajo
  `/admin`), por lo que `src/proxy.ts` no la intercepta y sirve sin sesión — no
  contiene datos sensibles (nombre, iconos, alcance).
- `proxy.ts` quedó **intacto**.

## 11. Autenticación (flujo real)

El flujo real del repositorio es **`signInWithPassword`** en `/admin/login`
(no existe Magic Link ni callback de código): sesión en cookies `@supabase/ssr`
refrescadas por `src/proxy.ts`. Como login y panel están **dentro** de `/admin`,
el scope no afecta a la autenticación. **No se modificó nada de auth.**

## 12. Compatibilidad y limitaciones por plataforma

- **Android/Chrome:** instalación por `beforeinstallprompt` o menú. Requiere
  interacción previa con la página y ~30 s de permanencia (heurísticas de
  engagement): si el evento aún no emitió, la interfaz muestra el modo manual.
- **iPhone/iPad:** sin `beforeinstallprompt`; se muestran los pasos de Safari →
  Compartir → «Añadir a la pantalla de inicio». iOS usa los meta `appleWebApp`
  (añadidos en el layout del panel), no el manifest.
- **Cookies en iOS (verificado):** las apps de pantalla inicio tienen
  almacenamiento **aislado** de Safari (WebKit, bug 181849). Desde **iOS 17.2**
  las cookies se **copian una sola vez al crear el icono**; después las sesiones
  de Safari y de la PWA son **independientes**. La sesión de Supabase vive en
  cookies ⇒ funciona, y si la copia no existe, `/admin/login` está dentro del
  scope y el login se hace dentro de la app instalada.
- **Escritorio:** Chrome/Edge instalan; Safari añade al Dock/Dock-like vía
  compartir. `display: standalone` abre ventana propia.

## 13. Pruebas ejecutadas y resultados reales

| Prueba | Resultado |
|---|---|
| `npx tsc --noEmit` | ✅ sin errores |
| `npm test` | ✅ 32/32 (tests de correo intactos) |
| `npm run build` | ✅ ruta `ƒ /admin/ajustes`; rutas públicas sin cambios |
| Manifest servido con GET sin sesión | ✅ `200`, `Content-Type: application/manifest+json`, JSON válido |
| `<link rel=manifest>` en `/`, `/contacto`, `/servicios` | ✅ 0 apariciones |
| `apple-mobile-web-app` en público | ✅ 0 apariciones |
| `<link rel=manifest>` en `/admin/login` | ✅ 0 apariciones |
| `GET /admin/ajustes` sin sesión | ✅ `307 → /admin/login` (proxy intacto) |
| Estilos arbitrarios/inline en archivos nuevos | ✅ ninguno |
| `SELECT *` en actions | ✅ ninguno |
| Líneas por archivo nuevo | ✅ máximo 124 (límite 150) |

**No se añadieron tests unitarios:** el runner del repo (`npm test`) sólo
ejecuta `tests/email/*.test.js`; un test que el runner no recoge sería cobertura
falsa. La verificación fue `tsc` + build + smoke HTTP.

**Pendiente (no ejecutable en este entorno):** prueba en dispositivo real —
instalar en Android, instalar en iPhone, sesión tras abrir desde pantalla
inicio, interruptor en 4 estados en móvil, y guardado con cuenta no-admin
(rechazo esperado en servidor).

## 14. Riesgos y limitaciones conocidas

1. `beforeinstallprompt` puede no emitirse pronto (engagement de Chrome); la UI
   degrada a instrucciones del menú.
2. El evento se emite una sola vez por sesión de página: si se emitió antes de
   montar el componente, se pierde hasta la siguiente navegación (mitigable en
   una fase futura con un listener a nivel de módulo).
3. En iOS, si el icono se crea sin sesión en Safari, habrá que loguearse una vez
   dentro de la app (fluido, pero visible para el usuario).
4. `appleWebApp` en el layout del panel aplica también a `/admin/login` (misma
   ruta hermana del grupo): comportamiento deseado (la app instalada arranca en
   el panel; si la sesión cae, el login ocurre dentro de la ventana instalada).

## 15. Reservado para la fase Push

Service Worker propio, suscripción a push, almacenamiento de suscripciones,
envío desde el servidor, permisos de notificación, estrategias de caché y
cualquier funcionalidad offline. **Nada de esto existe hoy y ninguna tabla de
dispositivos fue creada.**
