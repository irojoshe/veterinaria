# ODD — PWA exclusiva del administrador

## Objetivo

Permitir instalar HuellaVet como PWA **sólo** para el panel `/admin`, con interruptor
de preferencia en nueva sección `/admin/ajustes`, sin Service Worker, sin tocar auth,
proxy, RLS ni el sitio público.

## Problema / por qué

El administrador necesita acceso cómodo desde el teléfono sin app nativa. La columna
`admins.pwa_admin_habilitada` ya existe y la política RLS `admins_actualiza_propio`
(UPDATE) fue creada y verificada por el usuario (GRANT UPDATE para `authenticated`).

## Alcance autorizado (Etapa 2, aprobada por el usuario)

- `public/huellavet-admin.webmanifest` — scope/start_url `/admin` (coincidencia por
  prefijo; sin rutas conflictivas, verificado: sólo 9 rutas `/admin*`).
- Iconos `public/icons/pwa-192.png`, `pwa-512.png` (sharp, desde el emblema del usuario).
- `src/app/admin/(panel)/ajustes/` — page + InterruptorPwa + InstalarPwa + actions.
- `metadata.manifest` y `appleWebApp` sólo en `(panel)/layout.tsx` (no root, no login).
- `types/index.ts` +`AdminPreferencias`; `navItems.tsx` +entrada; `AdminIcons.tsx`
  +`IconSettings`.
- `docs/arquitectura-pwa-admin.md` con lo realmente implementado.

## Fuera de alcance (prohibido)

Auth, `src/proxy.ts`, RLS, tablas, RPC, sitio público, Topbar, Service Worker,
push, offline, caché de admin, dependencias nuevas, `globals.css`.

## Calidad (Quality Gate)

≤150 líneas por archivo nuevo; sin `SELECT *`; try/catch explícito; Zod en escritura;
Server Component por defecto; estados activado/desactivado/guardando/error con
reversión si falla; sin valores arbitrarios de Tailwind ni estilos inline.

## Checklist

- [x] T1 Iconos PWA + manifest estático (route: inline — preferencia del usuario de ejecución directa)
- [x] T2 Tipos `AdminPreferencias` + metadata layout + IconSettings + navItems
- [x] T3 `ajustes/actions.ts`: lectura/escritura protegidas en servidor
- [x] T4 `page.tsx` + `InterruptorPwa.tsx` + `InstalarPwa.tsx`
- [x] T5 Verificación: `npx tsc --noEmit` ✓, `npm test` 32/32 ✓, `npm run build` ✓, smoke HTTP ✓, conteo de líneas ✓ (máx 124)
- [x] T6 `docs/arquitectura-pwa-admin.md` (17 apartados, sólo hechos verificados)
- [x] T7 Cierre ODD + informe final

## Criterios de aceptación

1. Público sin `<link rel=manifest>`; panel con él; login sin él.
2. Interruptor con 4 estados; error ⇒ valor persistido visible; anti doble-envío.
3. Instalación sólo ofrecida con preferencia activada, sólo en `/admin/ajustes`.
4. `scope`/`start_url` = `/admin`; manifest accesible sin sesión (no empieza por `/admin`).
5. Sin cambios de comportamiento en rutas públicas ni en el panel existente.
6. `npx tsc --noEmit` ✓, `npm test` 32/32 ✓, `npm run build` ✓.
7. Todos los archivos nuevos ≤150 líneas.

## Progreso

- [x] Etapa 1 diagnóstico + aclaraciones + aprobación de arquitectura
- [x] RLS resuelto por el usuario (política UPDATE + GRANT)
- [x] T1–T7 completados 2026-12-09
- Commit pendiente de petición del usuario (preferencia registrada: él commitea)

## Evidencia de verificación

- `npx tsc --noEmit` ✓ · `npm test` 32/32 ✓ · `npm run build` ✓ (`ƒ /admin/ajustes`)
- Manifest GET sin sesión: 200 + `application/manifest+json`
- 0 apariciones de `rel="manifest"` en público y login; 0 `appleWebApp` en público
- `/admin/ajustes` sin sesión: 307 → `/admin/login`
- Archivos nuevos: 26/124/52/94/113 líneas (≤150 ✓)
- Pendiente: pruebas manuales en dispositivos Android/iPhone (ver doc §13)
