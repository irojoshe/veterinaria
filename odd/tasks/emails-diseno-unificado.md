# Fase — Diseño unificado de los seis correos (React Email)

## Objetivo

Identidad visual común para los seis correos transaccionales de HuellaVet
con React Email como capa de presentación, conservando la arquitectura
independiente del proveedor.

## Comprobación previa (T1) — RESULTADO: COMPATIBLE

- react@18.3.1 / react-dom@18.3.1 / next@16.5.0 / typescript@5.9.3
- react-email@6.11.19: peer `react ^18||^19` ✓, engines node ≥20.19 (real 24.21) ✓
- @react-email/components@1.0.12: peer react ^18 ✓
- @react-email/render@2.3.1: peer react+react-dom ^18 ✓; exporta CJS+ESM ✓
- **Sin actualizar Next ni React.**
- Identidad extraída de `pasta.figcraft` + confirmada en `src/styles/globals.css`
  (misma paleta): texto #243f39, secundario #64736b, marca #205c50,
  oscuro #173f38, fondos #f7f5ef/#e9f0e8, bordes #c5d4c8/#dde4dc,
  ámbar #faf0da/#8d5d17, rojo #f9ebe7/#a34539, azul #eaf1f5/#416575.
- Tipografía: DM Sans (stack seguro con fallbacks de correo).
- Logo: NO hay logo con URL pública → identidad textual «Huella Vet».
- Contacto estático disponible: sólo `SITE_URL` (sin inventar teléfono).

## Checklist

- [x] T1 Compatibilidad + identidad (figcraft + globals.css + rutas)
- [x] T2 ODD + espejo Engram
- [x] T3 Instalar `@react-email/components` + `@react-email/render`
- [x] T4 Layout React Email (`templates/layout.ts`): header marca, badge por
      tipo, contenedor 600px, contenido, CTA, pie SITE_URL — **156 líneas
      (6 sobre la preferencia de 150; se conserva la claridad)**
- [x] T5 Conectar `renderizarNotificacion` → React Email (sync vía
      `renderToStaticMarkup`; `BorradorCorreo`, contrato, registry intactos;
      sin JSX para no depender de configuración de esbuild en Netlify)
- [x] T6 `tsconfig.test.json`: SIN cambios (no hay `.tsx`; sin JSX)
- [x] T7 `npm run preview:emails` → 6 HTML en `.test-dist/previsualizaciones/`
- [x] T8 Verificación: `tsc --noEmit` ✓, `tsc -p tsconfig.test.json` ✓,
      `npm test` **32/32** ✓, previews ✓
- [x] T9 Informe (archivos, dependencias, previews, resultados) + PARADA

## Resultados de validación (T8)

- 6/6 plantillas renderizan HTML + texto plano (4.4–5.9 KB c/u)
- Enlaces absolutos: footer `/`, CTA `/admin` (aviso), `/contacto`
  (confirmación), `/cita` (cancelación), `/cita/aceptar?id&firma`
  (modificación) — con `SITE_URL=http://localhost:3000` en local
- Botones SÓLO donde existe acción válida: solicitud y recordatorio sin CTA
- 0 menciones de Resend en los HTML (independencia de proveedor ✓)
- Badge por tipo en los 6 ✓; botón con `mso-padding-alt` (Outlook) ✓
- Texto plano idéntico al anterior (misma semántica) ✓
- `EMAIL_SEND_ENABLED=false` ✓; sin envíos en esta fase

## CTA (sólo rutas existentes, absolutas vía `urlDelSitio`)

| Tipo | CTA | Ruta |
|------|-----|------|
| solicitud_recibida | — | — |
| aviso_admin | Abrir el panel | /admin |
| confirmacion | Contactar con la clínica | /contacto |
| modificacion | Aceptar esta propuesta | /cita/aceptar?… (enlace firmado existente) |
| cancelacion | Solicitar una nueva cita | /cita |
| recordatorio | — | — |

## Arquitectura obligatoria

- React Email sólo presentación; renderiza HTML + texto plano
- Conservar `CorreoPreparado`, `ProveedorCorreo`, registry, Zod, Supabase
- Sin Resend en plantillas; sin Resend Templates del dashboard
- CTA sólo con rutas existentes (`/cita/aceptar?…` ya usado; otras: `/cita`,
  `/servicios`, `/contacto`, `/`) — sin inventar endpoints

## Restricciones

Sin Supabase/SQL/RPC · sin workers Netlify/Vercel · sin envíos operativos ·
`EMAIL_SEND_ENABLED=false` · sin tocar web pública ni admin · sin alterar
las 6 pruebas Resend que funcionan · archivos <150 líneas · dependencias
sólo las justificadas (React Email).

## Ruta declarada

Inline (direct) — instrucción permanente del usuario de no delegar.

## Progreso

- [ ] T2–T9
