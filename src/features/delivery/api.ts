import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { hasBackend, supabase } from '../../lib/supabase'
import type { DeliveryZone } from './types'

/**
 * Zone reads and writes.
 *
 * Reads are public (active zones only, per the RLS policy in 0013) because the
 * storefront has to price a basket for an anonymous visitor. Writes go through RLS
 * `is_admin()`, so the same client works for both sides and no service key is needed.
 */

const ZONE_COLUMNS =
  'id,name_ar,governorates,base_fee_piasters,included_grams,extra_per_kg_piasters,free_over_piasters,is_fallback,active,sort'

type ZoneRow = Omit<DeliveryZone, 'governorates'> & { governorates: string[] | null }

function toZone(row: ZoneRow): DeliveryZone {
  return { ...row, governorates: Array.isArray(row.governorates) ? row.governorates : [] }
}

export async function fetchDeliveryZones(): Promise<DeliveryZone[]> {
  if (!hasBackend()) return []
  const { data, error } = await supabase
    .from('delivery_zones')
    .select(ZONE_COLUMNS)
    .order('sort', { ascending: true })
    .order('name_ar', { ascending: true })

  if (error) throw error
  return ((data ?? []) as unknown as ZoneRow[]).map(toZone)
}

/** Admin view: includes inactive zones, which the public read policy hides. */
export async function fetchAdminDeliveryZones(): Promise<DeliveryZone[]> {
  if (!hasBackend()) throw new Error('Supabase is not configured')
  const { data, error } = await supabase
    .from('delivery_zones')
    .select(ZONE_COLUMNS)
    .order('sort', { ascending: true })
    .order('name_ar', { ascending: true })

  if (error) throw error
  return ((data ?? []) as unknown as ZoneRow[]).map(toZone)
}

export function useDeliveryZones() {
  return useQuery({
    queryKey: ['delivery-zones'],
    queryFn: fetchDeliveryZones,
    staleTime: 5 * 60_000,
  })
}

export function useAdminDeliveryZones() {
  return useQuery({
    queryKey: ['admin-delivery-zones'],
    queryFn: fetchAdminDeliveryZones,
    staleTime: 0,
  })
}

export type ZoneInput = {
  name_ar: string
  governorates: string[]
  base_fee_piasters: number | null
  included_grams: number
  extra_per_kg_piasters: number
  free_over_piasters: number | null
  is_fallback: boolean
  active: boolean
  sort: number
}

export async function createZone(input: ZoneInput): Promise<DeliveryZone> {
  if (!hasBackend()) throw new Error('Supabase is not configured')
  const { data, error } = await supabase
    .from('delivery_zones')
    .insert(input)
    .select(ZONE_COLUMNS)
    .single()

  if (error) throw error
  return toZone(data as unknown as ZoneRow)
}

export async function updateZone(id: string, input: Partial<ZoneInput>): Promise<DeliveryZone> {
  if (!hasBackend()) throw new Error('Supabase is not configured')
  const { data, error } = await supabase
    .from('delivery_zones')
    .update(input)
    .eq('id', id)
    .select(ZONE_COLUMNS)
    .single()

  if (error) throw error
  return toZone(data as unknown as ZoneRow)
}

export async function deleteZone(id: string): Promise<void> {
  if (!hasBackend()) throw new Error('Supabase is not configured')
  const { error } = await supabase.from('delivery_zones').delete().eq('id', id)
  if (error) throw error
}

/** Invalidate both the admin list and the public one; they are the same rows. */
export function useZoneMutations() {
  const queryClient = useQueryClient()
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin-delivery-zones'] })
    void queryClient.invalidateQueries({ queryKey: ['delivery-zones'] })
  }

  const create = useMutation({ mutationFn: createZone, onSuccess: invalidate })
  const update = useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<ZoneInput> }) => updateZone(id, input),
    onSuccess: invalidate,
  })
  const remove = useMutation({ mutationFn: deleteZone, onSuccess: invalidate })

  return { create, update, remove }
}

/**
 * Admin override of one order's delivery fee. The database recomputes the total, so
 * the console never has to do that arithmetic itself.
 */
export async function setOrderDeliveryFee(
  code: string,
  feePiasters: number,
): Promise<{ ok: boolean; error?: string; totalPiasters?: number }> {
  if (!hasBackend()) throw new Error('Supabase is not configured')
  const { data, error } = await supabase.rpc('admin_set_delivery_fee', {
    p_code: code,
    p_fee_piasters: feePiasters,
  })
  if (error) throw error
  return (data ?? {}) as { ok: boolean; error?: string; totalPiasters?: number }
}
