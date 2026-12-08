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

export type BundleRow = {
  id: string
  title_ar: string
  price_piasters: number
  ends_at: string | null
  active: boolean
  product_ids: string[]
}

export type ProductOption = { id: string; name_ar: string; retail_price_piasters: number | null }

function client() {
  if (!hasBackend()) throw new Error('backend-not-configured')
  return supabaseClient
}

export async function listOffers(): Promise<OfferRow[]> {
  const { data, error } = await client()
    .from('product_offers')
    .select('id,product_id,title_ar,qty,price_piasters,ends_at,active,sort')
    .order('sort')
  fail('تعذّر قراءة العروض', error)
  return (data ?? []) as OfferRow[]
}

export async function listBundles(): Promise<BundleRow[]> {
  const { data, error } = await client()
    .from('product_bundles')
    .select('id,title_ar,price_piasters,ends_at,active,product_bundle_items(product_id)')
    .order('sort')
  fail('تعذّر قراءة العروض المدمجة', error)
  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    title_ar: String(row.title_ar ?? ''),
    price_piasters: Number(row.price_piasters ?? 0),
    ends_at: typeof row.ends_at === 'string' ? row.ends_at : null,
    active: Boolean(row.active),
    product_ids: (Array.isArray(row.product_bundle_items) ? row.product_bundle_items : []).map(
      (item) => String((item as { product_id: string }).product_id),
    ),
  }))
}

export async function listProductOptions(): Promise<ProductOption[]> {
  const { data, error } = await client()
    .from('products')
    .select('id,name_ar,retail_price_piasters')
    .eq('active', true)
    .order('sort')
  fail('تعذّر قراءة المنتجات', error)
  return (data ?? []) as ProductOption[]
}

async function replaceBundleItems(bundleId: string, productIds: string[]) {
  const db = client()
  const { error: clearError } = await db.from('product_bundle_items').delete().eq('bundle_id', bundleId)
  fail('تعذّر حفظ منتجات العرض', clearError)
  const { error } = await db
    .from('product_bundle_items')
    .insert(productIds.map((productId) => ({ bundle_id: bundleId, product_id: productId })))
  fail('تعذّر حفظ منتجات العرض', error)
}

export type OfferDraft = {
  /** One product: a buy-N deal. Two or more: a combo. */
  productIds: string[]
  title_ar: string
  qty: number
  price_piasters: number
  ends_at: string | null
  active: boolean
}

export async function saveOffer(draft: OfferDraft, editingId?: string): Promise<void> {
  const db = client()
  const bundle = draft.productIds.length > 1

  if (bundle) {
    const row = {
      title_ar: draft.title_ar.trim().slice(0, 80),
      price_piasters: draft.price_piasters,
      ends_at: draft.ends_at,
      active: draft.active,
    }
    if (editingId) {
      const { error } = await db.from('product_bundles').update(row).eq('id', editingId)
      fail('تعذّر حفظ العرض', error)
      await replaceBundleItems(editingId, draft.productIds)
      return
    }
    const { data, error } = await db.from('product_bundles').insert(row).select('id').single()
    fail('تعذّر حفظ العرض', error)
    // .single() normally yields an object; tolerate an array so a PostgREST default
    // change cannot quietly write bundle items against a missing id.
    const created = Array.isArray(data) ? data[0] : data
    const bundleId = created && typeof created === 'object' ? String((created as { id: string }).id) : ''
    if (!bundleId) throw new Error('bundle-create-failed')
    await replaceBundleItems(bundleId, draft.productIds)
    return
  }

  const row = {
    product_id: draft.productIds[0],
    title_ar: draft.title_ar.trim().slice(0, 80),
    qty: Math.max(1, Math.round(draft.qty)),
    price_piasters: draft.price_piasters,
    ends_at: draft.ends_at,
    active: draft.active,
  }
  const { error } = editingId
    ? await db.from('product_offers').update(row).eq('id', editingId)
    : await db.from('product_offers').insert(row)
  fail('تعذّر حفظ العرض', error)
}

export async function deleteOffer(kind: 'offer' | 'bundle', id: string): Promise<void> {
  const table = kind === 'bundle' ? 'product_bundles' : 'product_offers'
  const { error } = await client().from(table).delete().eq('id', id)
  fail('تعذّر حذف العرض', error)
}

export function useOffers() {
  return useQuery({ queryKey: ['product-offers'], queryFn: listOffers })
}

export function useBundles() {
  return useQuery({ queryKey: ['product-bundles'], queryFn: listBundles })
}

export function useProductOptions() {
  return useQuery({ queryKey: ['product-options'], queryFn: listProductOptions, staleTime: 60_000 })
}

function useInvalidateOffers() {
  const queryClient = useQueryClient()
  return () => {
    for (const key of ['product-offers', 'product-bundles', 'products']) {
      void queryClient.invalidateQueries({ queryKey: [key] })
    }
  }
}

export function useSaveOffer() {
  const invalidate = useInvalidateOffers()
  return useMutation({
    mutationFn: (args: { draft: OfferDraft; editingId?: string }) => saveOffer(args.draft, args.editingId),
    onSuccess: invalidate,
  })
}

export function useDeleteOffer() {
  const invalidate = useInvalidateOffers()
  return useMutation({
    mutationFn: (args: { kind: 'offer' | 'bundle'; id: string }) => deleteOffer(args.kind, args.id),
    onSuccess: invalidate,
  })
}

export function isLive(endsAt: string | null, active: boolean): boolean {
  if (!active) return false
  return !endsAt || new Date(endsAt).getTime() > Date.now()
}

