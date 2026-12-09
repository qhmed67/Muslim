import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { hasBackend, supabase as supabaseClient } from '../../lib/supabase'
import { FALLBACK_COLORS, registerColors, slugifyColor, type ColorChoice } from './colors'
import type { StockStatus } from './types'

type ColorRow = { key: string; name_ar: string; hex: string }

async function loadColors(): Promise<ColorChoice[]> {
  if (!hasBackend()) return FALLBACK_COLORS
  const { data, error } = await supabaseClient
    .from('product_colors')
    .select('key,name_ar,hex')
    .order('sort')
    .order('name_ar')

  // A missing table (migration not applied yet) must not blank the storefront.
  if (error) {
    if (import.meta.env.DEV) console.warn('[colors] falling back to seed colours:', error.message)
    return FALLBACK_COLORS
  }

  const colors = ((data ?? []) as ColorRow[]).map((row) => ({
    key: row.key,
    label: row.name_ar,
    hex: row.hex,
  }))
  if (colors.length === 0) return FALLBACK_COLORS
  registerColors(colors)
  return colors
}

export function useColors() {
  return useQuery({
    queryKey: ['product-colors'],
    queryFn: loadColors,
    staleTime: 5 * 60_000,
    // Everything that prints a colour name reads the registry, so keep it warm and
    // fall back quietly rather than showing a raw key to a customer.
    placeholderData: FALLBACK_COLORS,
  })
}

export type NewColor = { name_ar: string; hex: string; key?: string }

export function useSaveColor() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (color: NewColor) => {
      if (!hasBackend()) throw new Error('backend-not-configured')
      const name = color.name_ar.trim()
      if (!name) throw new Error('اسم اللون مطلوب')
      // Arabic names slugify to nothing, so fall back to the hex when no key is given.
      const key = slugifyColor(color.key || '') || `c-${color.hex.replace('#', '').toLowerCase()}`
      const { error } = await supabaseClient
        .from('product_colors')
        .upsert({ key, name_ar: name, hex: color.hex.toUpperCase() }, { onConflict: 'key' })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['product-colors'] }),
  })
}

export const STOCK_STATUS_LABEL: Record<StockStatus, string> = {
  available: 'متاح',
  limited: 'كمية محدودة',
  out: 'غير متاح',
}

/**
 * Remove a palette colour, but only when nothing uses it: a product's colour
 * list or a variant would otherwise keep a key whose name and hex are gone.
 */
export async function deleteColor({ key, force = false }: { key: string; force?: boolean }): Promise<void> {
  if (!hasBackend()) throw new Error('backend-not-configured')
  if (!force) {
    const [products, variants] = await Promise.all([
      supabaseClient.from('products').select('id', { count: 'exact', head: true }).contains('colors', [key]),
      supabaseClient.from('product_variants').select('id', { count: 'exact', head: true }).eq('color', key),
    ])
    // If the counts cannot be read, do not block the owner; try the delete.
    if (!products.error && !variants.error) {
      const used = (products.count ?? 0) + (variants.count ?? 0)
      if (used > 0) {
        throw new Error(
          `اللون مستخدم في ${products.count ?? 0} منتج و${variants.count ?? 0} صنف. شيله منهم الأول.`,
        )
      }
    }
  }
  // select() makes PostgREST tell us which rows were actually deleted. Without
  // it a delete filtered out by RLS looks like a success (204, zero rows).
  const { data, error } = await supabaseClient.from('product_colors').delete().eq('key', key).select('key')
  if (error) throw new Error(error.message)
  if (!data || data.length === 0) {
    throw new Error('اللون مش موجود في القاعدة أو الحساب مش أدمن. سجّل دخول تاني وجرّب.')
  }
}

export function useDeleteColor() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: deleteColor,
    // Drop it from the open forms immediately, then re-read the palette.
    onSuccess: (_result, { key }) => {
      queryClient.setQueryData<ColorChoice[]>(['product-colors'], (current) =>
        current ? current.filter((color) => color.key !== key) : current,
      )
      void queryClient.invalidateQueries({ queryKey: ['product-colors'] })
    },
  })
}
