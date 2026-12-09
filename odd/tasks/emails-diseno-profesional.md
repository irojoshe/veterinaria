# FASE — Diseño profesional de correos transaccionales HuellaVet

## Objetivo
Los seis correos con identidad visual profesional (React Email): cabecera verde, fotografía horizontal de mascotas, badge, saludo, tarjeta de cita, botón CTA y pie de marca — tokens exactos, tipografía DM Sans, compatibilidad con clientes de correo. React Email sigue siendo sólo capa de presentación.

## Restricciones (de la especificación)
- Conservar: layout/base/comunes/plantillas, contratos `CorreoPreparado`/`ProveedorCorreo`, registry, Zod.
- Sin Resend en la presentación; sin nuevo proveedor; sin actualizar React/Next/React Email.
- Sin Supabase/RPC/worker/envíos; `EMAIL_SEND_ENABLED=false`; sin tocar web pública ni admin.
- Imagen: una sola foto horizontal (1200x500, 150–250KB) alojada en ImageKit (sistema existente) o `public/`; URL absoluta HTTPS; alt en español; sin Base64.
- Documentar URL de origen, autor y licencia de la foto.
- Preferencia <150 líneas/archivo (excepciones justificadas).
- Entrega: 6 previews HTML + tabla de acciones/enlaces + tsc + npm test. PARADA final (sin envíos).

## Identidad (tokens exactos)
Header `#173f38` · CTA/verde `#205c50` · texto `#243f39` · secundario `#64736b` · fondo `#f7f5ef` · blanco `#fff` · pendiente `#faf0da`/`#8d5d17` · cancelación `#f9ebe7`/`#a34539` · azul `#eaf1f5`/`#416575`.
Badges: SOLICITUD RECIBIDA (ámbar) · NUEVA SOLICITUD (azul) · CITA CONFIRMADA (verde `#e9f0e8`/`#205c50`, fondo verde de pasta.figcraft) · CAMBIO PROPUESTO (azul) · CITA CANCELADA (rojo) · RECORDATORIO (ámbar — decisión: aviso de acción inminente; la spec permite ámbar o verde).
Tipografía: marca 30/36 700 · saludo 28/34 700 · título 28/34 700 · cuerpo 16/24 · etiquetas 14/20 · valores 16/22 · badges 12–13 · footer 13/20. DM Sans + Arial fallback.

## Checklist
- [x] T1 Exploración (ImageKit, tools, layout/base/plantillas, tests) — completada
- [x] T2 Fotografía: selección manual (licencia comercial, horizontal ≥1600x900), descarga 1200x500, subida a ImageKit, URL verificada, procedencia documentada
- [x] T3 ODD + espejo Engram (este documento)
- [x] T4 layout.ts: cabecera 30/36 + subtítulo, foto, contenido 32/20px (media query), badge uppercase, pie con mensaje de marca + SITE_URL
- [x] T5 base.ts + piezas.ts: `saludo?` en EsquemaCorreo, tipografía exacta, tarjeta con borde verde (omite vacíos/`—`), CTA píldora centrado, texto plano con saludo y CTA
- [x] T6 Plantillas: títulos/mensajes/CTA según spec (tabla abajo); recordatorio gana CTA /contacto; HMAC intacto (c9 ✓)
- [x] T7 previsualizar.ts con comprobaciones (doctype, badge, foto HTTPS+alt, sin Resend, <100KB, texto, CTA)
- [x] T8 Verificación: `npx tsc --noEmit` ✓, `tsc -p tsconfig.test.json` ✓, `npm test` **32/32** ✓, previews **6/6 comprobaciones OK** ✓
- [x] T9 Informe: archivos, dependencias (ninguna nueva), previews, tabla de acciones/enlaces + PARADA

## CTA (sólo rutas existentes, absolutas vía urlDelSitio)
| Tipo | Botón | Destino |
|---|---|---|
| solicitud_recibida | — | — |
| aviso_admin | Abrir panel de citas | /admin |
| confirmacion | Contactar con la clínica | /contacto |
| modificacion | Revisar propuesta | enlace firmado HMAC existente (token intacto) |
| cancelacion | Solicitar otra cita | /cita |
| recordatorio | Contactar con la clínica | /contacto |

## Títulos (spec §7)
solicitud: "Hemos recibido tu solicitud." · aviso: "Hay una nueva solicitud de cita." · confirmacion: "Tu cita está confirmada." · modificacion: "Tenemos una propuesta para tu cita." · cancelacion: "Tu cita ha sido cancelada." · recordatorio: "Mañana tienes una cita."
Saludo personalizado (`Hola {nombre},`) en los cinco correos al cliente; aviso_admin sin saludo personal (destinatario interno).

## Procedencia de la fotografia
- **Título**: "Dog and Cat Walking Outdoors in Romania"
- **Autor**: Septimiu Lupea (Pexels)
- **Licencia**: Pexels License — uso libre incluido comercial, sin atribución obligatoria (se documenta igualmente)
- **URL de origen**: https://www.pexels.com/photo/dog-and-cat-walking-outdoors-in-romania-30642736/
- **Original**: 3403x2202 (Nikon Z6 II, 150mm f/8, 08-feb-2025) — descargado a `/tmp/opencode/foto/orig.jpg`
- **Preparada**: 1200x500 JPG, 147.125 bytes (rango orientativo 150–250KB: el CDN de origen ya optimiza y el entorno no tiene ImageMagick/PIL para re-codificar; calidad suficiente para 600px de ancho)
- **Alojada en**: ImageKit del proyecto — https://ik.imagekit.io/dwtmydk88/emails/huellavet-hero-1200x500.jpg (fileId `6b182d37ead997d09acafbf9`, verificada HTTP 200 `image/jpeg`)
- **Nota alias**: `https://ik.imagekit.io/VeterinariaMia/...` devuelve 404 para archivos nuevos; se usa el host canónico `dwtmydk88` (mismo CDN de la cuenta). Si el alias se activa, sustituir la constante `FOTO_HERO`.
- **Alt**: "Perro y gato caminando juntos en un prado soleado" (descripción real de la foto; el correo se entiende aunque las imágenes estén bloqueadas: cabecera y contenido son texto)

## Archivos
- `src/lib/email/templates/layout.ts` (157 líneas — excepción justificada: shell único cabecera+foto+contenido+pie; se extrajo `piezas.ts` para no fragmentar más)
- `src/lib/email/templates/piezas.ts` (nuevo: TablaDatos tarjeta + BotonCta)
- `src/lib/email/templates/base.ts` (saludo + tipografía exacta)
- `src/lib/email/templates/{solicitud,aviso,estado,recordatorio}.ts` (títulos/saludos/CTA)
- `tests/plantillas/previsualizar.ts` (comprobaciones §11)
- Sin dependencias nuevas · sin cambios en registry/Zod/Supabase/web/admin · `EMAIL_SEND_ENABLED=false` · sin envíos

## Verificación (T8)
- `npx tsc --noEmit` ✓ · `tsc -p tsconfig.test.json` ✓ · `npm test` 32/32 ✓ (c9 `/cita/aceptar` intacto)
- 6/6 previews: doctype, badge, foto HTTPS+alt, sin Resend, <100KB (6,3–7,7KB), texto plano, CTA correcto
- HTML con `width="1200" height="500"`, `display:block; width:100%; max-width:600px; height:auto; border:0`, `mso-padding-alt` en botones
- Texto plano incluye saludo, título, datos, enlace CTA (verificado en recordatorio)
