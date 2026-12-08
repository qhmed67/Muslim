import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { hasBackend, supabase as supabaseClient } from '../../lib/supabase'
import { fail } from './catalogApi'

export type OfferRow = {
  id: string
  product_id: string
  title_ar: string
  qty: number
  price_piasters: number
  ends_at: string | null
  active: boolean
  sort: number
}

export type ProductOption = { id: string; name_ar: string; retail_price_piasters: number | null }

const OFFER_COLUMNS = 'id,product_id,title_ar,qty,price_piasters,ends_at,active,sort'

function client() {
  if (!hasBackend()) throw new Error('backend-not-configured')
  return supabaseClient
}

export async function listOffers(): Promise<OfferRow[]> {
  const { data, error } = await client()
    .from('product_offers')
    .select(OFFER_COLUMNS)
    .order('sort')
    .order('created_at', { ascending: false })
  fail('تعذّر قراءة العروض', error)
  return (data ?? []) as OfferRow[]
}

export async function listProductOptions(): Promise<ProductOption[]> {
  const { data, error } = await client()
    .from('products')
    .select('id,name_ar,retail_price_piasters')
    .eq('active', true)
    .order('sort')
    .order('name_ar')
  fail('تعذّر قراءة المنتجات', error)
  return (data ?? []) as ProductOption[]
}

export type OfferInput = {
  id?: string
  product_id: string
  title_ar: string
  qty: number
  price_piasters: number
  ends_at: string | null
  active: boolean
}

export async function saveOffer(input: OfferInput): Promise<void> {
  const db = client()
  const row = {
    product_id: input.product_id,
    title_ar: input.title_ar.trim().slice(0, 80),
    qty: Math.max(1, Math.round(input.qty)),
    price_piasters: input.price_piasters,
    ends_at: input.ends_at,
    active: input.active,
  }
  const { error } = input.id
    ? await db.from('product_offers').update(row).eq('id', input.id)
    : await db.from('product_offers').insert(row)
  fail('تعذّر حفظ العرض', error)
}

export async function deleteOffer(id: string): Promise<void> {
  const { error } = await client().from('product_offers').delete().eq('id', id)
  fail('تعذّر حذف العرض', error)
}

export function useOffers() {
  return useQuery({ queryKey: ['product-offers'], queryFn: listOffers })
}

export function useProductOptions() {
  return useQuery({ queryKey: ['product-options'], queryFn: listProductOptions, staleTime: 60_000 })
}

export function useSaveOffer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: saveOffer,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['product-offers'] })
      void queryClient.invalidateQueries({ queryKey: ['products'] })
    },
  })
}

export function useDeleteOffer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: deleteOffer,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['product-offers'] })
      void queryClient.invalidateQueries({ queryKey: ['products'] })
    },
  })
}

/** 'منتهي' / 'نشط' / 'موقوف' / 'مجدول' — what the owner needs to know at a glance. */
export function offerState(offer: OfferRow): { label: string; tone: 'ok' | 'off' | 'done' } {
  if (!offer.active) return { label: 'موقوف', tone: 'off' }
  if (offer.ends_at && new Date(offer.ends_at) <= new Date()) return { label: 'منتهي', tone: 'done' }
  return { label: 'نشط', tone: 'ok' }
}
