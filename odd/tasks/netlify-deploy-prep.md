# Preparación de despliegue manual en Netlify

## Objetivo

Dejar HuellaVet lista para que el usuario realice **él mismo** el despliegue por
Git + Netlify, con todas las variables de entorno agrupadas y verificado que
nada impide el build ni expone secretos.

## Problema

No existía ninguna configuración declarada de despliegue: ni `netlify.toml`,
ni control de versión de Node, ni lista única de variables de entorno. Además
`apikey Resend/` no estaba ignorado por Git, con riesgo de commit accidental.

## Por qué

- El despliegue lo hace el usuario a mano; cualquier valor que tenga que
  descubrir por su cuenta es un fallo de preparación.
- Next.js 16 exige Node `>=20.9.0`; sin declararlo, un build en una imagen
  con Node 18 fallaría sin motivo aparente.
- La función programada no devuelve cuerpo a nadie: sin log no hay forma de
  comprobar que corrió.

## Alcance

| # | Tarea | Estado |
| --- | --- | --- |
| 1 | Auditar compatibilidad Next.js 16 + Netlify (build, rutas, proxy, funciones, Supabase, Resend, secretos, URLs) | hecho |
| 2 | Crear `netlify.toml` mínimo (build, publish, functions, Node) | hecho |
| 3 | Ignorar `apikey Resend/` en Git | hecho |
| 4 | Log del informe en la función programada | hecho |
| 5 | Inventario completo de variables de entorno agrupadas | hecho |
| 6 | Verificar `npx tsc --noEmit` y `next build` | hecho |
| 7 | Entregar informe final con pasos de Git y Netlify | hecho |

## Fuera de alcance

- Cualquier `git add`, commit, push o despliegue.
- Activar `EMAIL_SEND_ENABLED=true` o enviar un correo real.
- Modificar RPC, tablas, índices, triggers, permisos o políticas RLS.
- Cambiar las ocho citas reales o el histórico de `notificaciones`.
- Actualizar React 18 → 19 (cambio de dependencias, requiere autorización).
- Tocar los módulos existentes que ya superan 150 líneas (`mascotas`,
  `servicios`, `negocio`, `SubirFoto`): son ajenos a esta tarea.

## Restricciones

- Sin commits, sin staging, sin push, sin despliegue.
- Sin instalar dependencias.
- Conservar arquitectura y estilos; límite ~150 líneas por archivo.
- Ejecutar `npx tsc --noEmit` y `npx next build` al cierre.
- No imprimir valores secretos de `.env.local` ni la API key de Resend.

## Criterios de aceptación

- [x] `netlify.toml` presente y coherente con Next.js 16.
- [x] `npx tsc --noEmit` exit 0.
- [x] `npx next build` exit 0.
- [x] Ningún secreto (`RESEND_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
      `IMAGEKIT_PRIVATE_KEY`, `CITA_ACEPTACION_SECRET`) en `.next/static`.
- [x] `apikey Resend/` ignorado por Git.
- [x] Variables de entorno en un único bloque, agrupadas por categoría.
- [x] Informe final entregado y parada sin activar envíos.

## Evidencia de verificación (2026-12-04)

- `npx tsc --noEmit` → exit 0; tsconfig temporal con `netlify/functions` → exit 0.
- `npx next build` → exit 0, `✓ Compiled successfully`, `Finished TypeScript`,
  19 páginas, `ƒ Proxy (Middleware)` (Next reconoce `src/proxy.ts`).
- esbuild del worker → exit 0, sin `next/headers`.
- Secretos en `.next/static`: 0 coincidencias para `RESEND`,
  `SUPABASE_SERVICE_ROLE`, `IMAGEKIT_PRIVATE`, `CITA_ACEPTACION_SECRET`.
- Simulación del worker → 8 corridas, snapshot de `notificaciones` idéntico
  antes/después (0 escrituras).
- `git check-ignore "apikey Resend/apikey_resend.md"` → ahora ignorado.

## Riesgos abiertos (sin poder verificar en local)

- Netlify no declara soporte explícito para `src/proxy.ts` (Next 16); Next sí
  lo compila a `.next/server/middleware.js`. Verificar tras el despliegue.
- Extensión `.mts` de la función programada: confirmar que Netlify la empaqueta.
- React 18 con Next 16 emite aviso de deprecación (Next 17 lo eliminará).
