import { createSupabaseServerClient } from '@/lib/supabase/server'
import type { Cita, EstadoCita } from '@/lib/types'

export interface EstadoResultado {
  success: boolean
  error?: string
}

export const CITA_COLUMNS =
  'id, propietario_nombre, propietario_email, propietario_telefono, mascota_nombre, fecha, hora, fecha_propuesta, hora_propuesta, motivo, estado, created_at, servicios(nombre)'

export interface CitaRow {
  id: string
  propietario_nombre: string
  propietario_email: string
  propietario_telefono: string
  mascota_nombre: string
  fecha: string
  hora: string
  fecha_propuesta: string | null
  hora_propuesta: string | null
  motivo: string
  estado: string
  created_at: string
  servicios: { nombre: string } | null
}

const STATUS_BY_RAW_VALUE: Record<string, EstadoCita> = {
  pending: 'pendiente',
  pendiente: 'pendiente',
  rescheduled: 'reprogramada',
  reprogramada: 'reprogramada',
  confirmed: 'confirmada',
  confirmada: 'confirmada',
  completed: 'atendida',
  atendida: 'atendida',
  completada: 'atendida',
  canceled: 'cancelada',
  cancelled: 'cancelada',
  cancelada: 'cancelada',
}

export function normalizeCitaStatus(value: string): EstadoCita {
  const status = STATUS_BY_RAW_VALUE[value.trim().toLowerCase()]

  if (status) return status

  console.warn('[citas] Unknown appointment status:', value)
  return 'pendiente'
}

export function mapCitaRow(row: CitaRow): Cita {
  const { estado, servicios, ...cita } = row

  return {
    ...cita,
    servicios: servicios ?? undefined,
    estado: normalizeCitaStatus(estado),
  }
}

export async function getCitas(): Promise<Cita[]> {
  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase
    .from('citas')
    .select(CITA_COLUMNS)
    .order('fecha', { ascending: false })
    .order('hora', { ascending: false })

  if (error) {
    console.error('[citas] getCitas:', error.message)
    throw new Error('No se pudieron cargar las citas.')
  }

  return ((data ?? []) as unknown as CitaRow[]).map(mapCitaRow)
}
