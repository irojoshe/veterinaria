-- =====================================================================
-- Fase 2 — admin_confirmar_cita: confirmar EXCLUSIVAMENTE citas pendientes
-- ---------------------------------------------------------------------
-- ARCHIVO INDEPENDIENTE. No ejecutar sin autorización expresa.
-- Orden: aceptar_reprogramacion ya existe y se cumple; NO se toca aquí.
--
-- ÚNICO CAMBIO FUNCIONAL DE ESTA FASE:
--
--     IF v_cita.estado <> 'pendiente' THEN
--
-- Todo lo demás conserva el comportamiento original de la función:
--   * respuestas JSONB de error: NOT_FOUND, INVALID_STATE, SLOT_CONFLICT
--   * éxito con ok, code, cita_id y notificacion_id
--   * bloqueo global (74122001, 1)
--   * comprobación de administrador
--   * FOR UPDATE
--   * _cita_tiene_solapamiento
--   * limpieza de fecha_propuesta / hora_propuesta y updated_at
--   * notificación idempotente vía _cita_insertar_notificacion
--   * SECURITY DEFINER, search_path vacío y permisos actuales (sin GRANT)
--
-- Mecanismo: PostgreSQL no permite editar el cuerpo de una función plpgsql
-- sin reemplazarla, así que se usa CREATE OR REPLACE. Los privilegios y el
-- comentario previo se conservan (OR REPLACE no los pisa).
--
-- Notas:
--   N1. Las vías de fallo devuelven JSONB, no lanzan excepción. Única
--       excepción: el permiso de administrador, que sigue elevando
--       42501 (HTTP 403), que es lo que ya observa el cliente.
--   N2. event_key = 'cita:<uuid>:confirmacion' y payload con fecha, hora,
--       mascota_nombre, mascota_especie, servicio_nombre y
--       propietario_nombre, según las filas reales de `notificaciones`.
--   N3. No se agrega una guarda que compare p_fecha/p_hora con las
--       columnas de la cita: no existía y añadirla cambiaría el
--       comportamiento.
--   N4. No se tocan los GRANT: esta RPC corre con el cliente de SESIÓN
--       (citas-estado.ts:36), rol efectivo `authenticated`. Sólo
--       aceptar_reprogramacion —service_role— es exclusiva.
-- =====================================================================

create or replace function public.admin_confirmar_cita(
  p_cita_id uuid,
  p_fecha   date,
  p_hora    time
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_estado   text;
  v_email    text;
  v_duracion integer;
  v_nombre   text;
  v_especie  text;
  v_servicio text;
  v_dueno    text;
  v_nid      uuid;
begin
  ------------------------------------------------------------------
  -- 1. Permiso administrativo real. Sin sesión de admin -> 42501.
  ------------------------------------------------------------------
  if not public._cita_es_admin() then
    raise exception 'autorizacion requerida: no eres administrador'
      using errcode = '42501';
  end if;

  ------------------------------------------------------------------
  -- 2. Bloqueo global compartido: MISMA clave que
  --    admin_crear_cita_manual, admin_cancelar_cita y
  --    aceptar_reprogramacion.
  ------------------------------------------------------------------
  perform pg_catalog.pg_advisory_xact_lock(74122001, 1);

  ------------------------------------------------------------------
  -- 3. Lectura de la fila YA bloqueada (FOR UPDATE).
  ------------------------------------------------------------------
  -- Una sola tabla en el FROM: así el FOR UPDATE no choca con las
  -- restricciones de bloqueo sobre el lado anulable de un outer join.
  select c.estado,
         c.propietario_email,
         coalesce(c.duracion_minutos_snapshot, 30),
         c.mascota_nombre,
         c.mascota_especie,
         coalesce(c.servicio_nombre_snapshot, ''),
         c.propietario_nombre
    into v_estado, v_email, v_duracion,
         v_nombre, v_especie, v_servicio, v_dueno
    from public.citas c
   where c.id = p_cita_id
     for update;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'NOT_FOUND');
  end if;

  ------------------------------------------------------------------
  -- 4. ÚNICO CAMBIO DE ESTA FASE: únicamente pendiente -> confirmada.
  --    Una reprogramada sólo puede pasar a confirmada por el cliente
  --    (aceptar_reprogramacion) o a cancelada por el administrador.
  ------------------------------------------------------------------
  if v_estado <> 'pendiente' then
    return jsonb_build_object('ok', false, 'code', 'INVALID_STATE');
  end if;

  ------------------------------------------------------------------
  -- 5. Disponibilidad: reutiliza la MISMA función del módulo, sin
  --    duplicar lógica. Intervalos [inicio, fin) y duración por
  --    defecto de 30 minutos viven allí, no aquí.
  ------------------------------------------------------------------
  if public._cita_tiene_solapamiento(p_cita_id, p_fecha, p_hora, v_duracion) then
    return jsonb_build_object('ok', false, 'code', 'SLOT_CONFLICT');
  end if;

  ------------------------------------------------------------------
  -- 6. Actualización atómica, idéntica a la original: estado, fecha y
  --    hora definitivas, limpieza de la propuesta y updated_at.
  --    (Si el trigger trg_citas_updated también lo escribe, no cambia
  --    nada: ambas rutas escriben el instante actual.)
  ------------------------------------------------------------------
  update public.citas
     set estado          = 'confirmada',
         fecha           = p_fecha,
         hora            = p_hora,
         fecha_propuesta = null,
         hora_propuesta  = null,
         updated_at      = now()
   where id = p_cita_id;

  ------------------------------------------------------------------
  -- 7. Notificación idempotente. _cita_insertar_notificacion resuelve
  --    el conflicto de event_key (constraint único) y devuelve el id
  --    del registro, existente o recién creado. No envía correo.
  ------------------------------------------------------------------
  v_nid := public._cita_insertar_notificacion(
    p_cita_id   => p_cita_id,
    p_tipo      => 'confirmacion',
    p_email     => v_email,
    p_event_key => 'cita:' || p_cita_id::text || ':confirmacion',
    p_payload   => jsonb_build_object(
                     'fecha', p_fecha,
                     'hora', p_hora,
                     'mascota_nombre', v_nombre,
                     'mascota_especie', v_especie,
                     'servicio_nombre', v_servicio,
                     'propietario_nombre', v_dueno
                   )
  );

  return jsonb_build_object(
    'ok', true,
    'code', 'CONFIRMED',
    'cita_id', p_cita_id,
    'notificacion_id', v_nid
  );
end;
$$;

-- Sin cambios de privilegios: ver N4. OR REPLACE conserva los grants.

comment on function public.admin_confirmar_cita(uuid, date, time) is
  'Fase 2. Confirma una cita administrativamente. Solo admite ' ||
  'pendiente -> confirmada; desde reprogramada solo puede pasar a ' ||
  'confirmada via aceptar_reprogramacion. Usa el bloqueo global ' ||
  '74122001,1, valida disponibilidad con _cita_tiene_solapamiento e ' ||
  'inserta una notificacion idempotente. Devuelve JSONB con ok, code, ' ||
  'cita_id y notificacion_id; los errores devuelven ok=false con ' ||
  'code NOT_FOUND, INVALID_STATE o SLOT_CONFLICT.';

-- =====================================================================
-- PASO 0 — PRE-FLIGHT (sólo lectura, ANTES del Paso 1)
-- ---------------------------------------------------------------------
--   select pg_get_functiondef(p.oid)
--     from pg_proc p
--    where p.proname = 'admin_confirmar_cita'
--      and p.pronamespace = 'public'::regnamespace;
--
-- PASO 1 — APLICAR (requiere autorización expresa)
-- ---------------------------------------------------------------------
--   Pegar este archivo completo en el SQL Editor de Supabase y ejecutar.
--
-- PASO 2 — VERIFICAR
-- ---------------------------------------------------------------------
--   select p.prosecdef as security_definer,
--          p.proconfig  as search_path,
--          pg_get_functiondef(p.oid) like '%v_estado <> ''pendiente''%'          as solo_pendiente,
--          pg_get_functiondef(p.oid) like '%pg_advisory_xact_lock(74122001, 1)%' as lock_global,
--          pg_get_functiondef(p.oid) like '%_cita_tiene_solapamiento%'           as reutiliza_solapamiento,
--          pg_get_functiondef(p.oid) like '%_cita_es_admin()%'                   as valida_admin,
--          pg_get_functiondef(p.oid) like '%''SLOT_CONFLICT''%'                  as conserva_slot_conflict,
--          pg_get_functiondef(p.oid) like '%''notificacion_id''%'                as conserva_nid
--     from pg_proc p
--    where p.proname = 'admin_confirmar_cita'
--      and p.pronamespace = 'public'::regnamespace;
--   -- Esperado: 1 fila, security_definer = t, las 6 banderas = t.
--
--   -- Debe seguir respondiendo 403 sin sesión de admin:
--   select public.admin_confirmar_cita(
--            '00000000-0000-0000-0000-000000000000'::uuid,
--            current_date, '10:00:00'::time);
--   -- Esperado: error 42501 / HTTP 403, no un JSONB.
-- =====================================================================
