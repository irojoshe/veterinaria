-- =====================================================================
-- Fase 4 — Aceptación pública de la reprogramación de una cita
-- ---------------------------------------------------------------------
-- Ejecutar en el SQL Editor de Supabase con el rol `postgres`.
--
-- Por qué existe esta función:
--   * El enlace de aceptación lo abre un visitante anónimo, así que la
--     acción no puede pasar por `admin_confirmar_cita` (exige `auth.uid()`
--     de un administrador autenticado).
--   * PostgREST no admite un UPDATE con subconsulta, así que la
--     comprobación atómica de disponibilidad sólo puede vivir aquí.
--   * Sigue la misma lógica que el resto del módulo: sólo cuenta como
--     ocupado el estado `confirmada`, con intervalos [inicio, fin) y
--     duración por defecto de 30 minutos.
--
-- Seguridad: SECURITY DEFINER + EXECUTE sólo para `service_role`,
-- porque la llamada la hace el servidor de Next.js, nunca el navegador.
-- =====================================================================

create or replace function public.aceptar_reprogramacion(
  p_cita_id uuid,
  p_fecha   date,
  p_hora    time
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_estado     text;
  v_fecha_prop  date;
  v_hora_prop   time;
  v_duracion    integer;
  v_dia_inicio  date;
  v_dia_fin     date;
begin
  ------------------------------------------------------------------
  -- 1. Lectura sin bloqueo: descarta peticiones inválidas barato.
  ------------------------------------------------------------------
  select estado,
         fecha_propuesta,
         hora_propuesta,
         coalesce(duracion_minutos_snapshot, 30)
    into v_estado, v_fecha_prop, v_hora_prop, v_duracion
    from public.citas
   where id = p_cita_id;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'NOT_FOUND');
  end if;

  if v_estado <> 'reprogramada' then
    return jsonb_build_object('ok', false, 'code', 'INVALID_STATE', 'estado', v_estado);
  end if;

  -- El token se firmó contra esta propuesta exacta: si cambió, caducó.
  if v_fecha_prop is null
     or v_hora_prop is null
     or v_fecha_prop <> p_fecha
     or v_hora_prop <> p_hora then
    return jsonb_build_object('ok', false, 'code', 'STALE_PROPOSAL');
  end if;

  ------------------------------------------------------------------
  -- 2. Serialización por día.
  --    Se bloquean el día de inicio y el día de fin del intervalo,
  --    siempre en orden creciente: dos peticiones que se solapan
  --    comparten al menos un día y no pueden formar ciclo, así que
  --    dos aceptaciones simultáneas quedan serializadas.
  ------------------------------------------------------------------
  v_dia_inicio := p_fecha;
  v_dia_fin := (p_fecha + make_interval(mins => v_duracion))::date;

  perform pg_advisory_xact_lock(hashtextextended('cita:' || v_dia_inicio::text, 0));
  if v_dia_fin <> v_dia_inicio then
    perform pg_advisory_xact_lock(hashtextextended('cita:' || v_dia_fin::text, 0));
  end if;

  ------------------------------------------------------------------
  -- 3. Segunda lectura ya serializada, con la fila de la cita bloqueada.
  ------------------------------------------------------------------
  select estado, fecha_propuesta, hora_propuesta
    into v_estado, v_fecha_prop, v_hora_prop
    from public.citas
   where id = p_cita_id
     for update;

  if v_estado <> 'reprogramada' then
    return jsonb_build_object('ok', false, 'code', 'INVALID_STATE', 'estado', v_estado);
  end if;

  if v_fecha_prop is null
     or v_hora_prop is null
     or v_fecha_prop <> p_fecha
     or v_hora_prop <> p_hora then
    return jsonb_build_object('ok', false, 'code', 'STALE_PROPOSAL');
  end if;

  ------------------------------------------------------------------
  -- 4. Disponibilidad con la misma función que usa el resto del módulo.
  ------------------------------------------------------------------
  if public._cita_tiene_solapamiento(p_cita_id, p_fecha, p_hora, v_duracion) then
    return jsonb_build_object('ok', false, 'code', 'SLOT_TAKEN');
  end if;

  ------------------------------------------------------------------
  -- 5. Confirmar y limpiar la propuesta ya aceptada.
  ------------------------------------------------------------------
  update public.citas
     set estado = 'confirmada',
         fecha = p_fecha,
         hora = p_hora,
         fecha_propuesta = null,
         hora_propuesta = null
   where id = p_cita_id;

  return jsonb_build_object('ok', true, 'code', 'ACCEPTED');
end;
$$;

revoke all on function public.aceptar_reprogramacion(uuid, date, time) from public;
revoke all on function public.aceptar_reprogramacion(uuid, date, time) from anon;
revoke all on function public.aceptar_reprogramacion(uuid, date, time) from authenticated;
grant execute on function public.aceptar_reprogramacion(uuid, date, time) to service_role;

comment on function public.aceptar_reprogramacion(uuid, date, time) is
  'Fase 4. Confirma una cita reprogramada desde el enlace público del ' ||
  'cliente. Re-valida estado y propuesta vigente bajo bloqueo de fila y ' ||
  'serializa por día con advisory locks para evitar solapamientos.';

-- ---------------------------------------------------------------------
-- Verificación esperada (con service_role o sesión de admin):
--   select public.aceptar_reprogramacion('<cita reprogramada>'::uuid, '<fecha propuesta>', '<hora propuesta>');
--   -> {"ok": true, "code": "ACCEPTED"}
--   select public.aceptar_reprogramacion('<misma cita>'::uuid, '<fecha>', '<hora>');
--   -> {"ok": false, "code": "INVALID_STATE", ...}
-- ---------------------------------------------------------------------
