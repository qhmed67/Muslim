import { Suspense, lazy, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { GhostButton, IconButton, Modal, Note, SelectField, TextField } from './catalogUi'
import { catalogError, deleteProduct, listCategories, listProducts, reorderProducts } from './catalogApi'
import { CATEGORY_KEYS, PRODUCT_KEYS } from './keys'
import type { AdminProduct } from './types'
import { readProductDraft, takeDriveReturn } from './productDraft'

// The form drags in the Google Drive client and the upload field; the list and the
// filter should paint without it.
const ProductForm = lazy(() => import('./ProductForm'))

/**
 * Product management: list (filterable by category), add, edit, delete, reorder by
 * `sort`. Every write goes through ProductForm, whose category field is required, so
 * a product can never be saved without belonging to a category.
 */

export default function ProductsSection() {
  const queryClient = useQueryClient()
  const [categoryId, setCategoryId] = useState('all')
  const [search, setSearch] = useState('')
  // Back from the Google consent page: reopen the form the saved draft belongs to.
  const [pendingDraft, setPendingDraft] = useState(() => (takeDriveReturn() ? readProductDraft() : null))
  const [editingState, setEditing] = useState<AdminProduct | null>(null)
  const [creating, setCreating] = useState(() => pendingDraft?.productId === null)
  const [pendingDelete, setPendingDelete] = useState<AdminProduct | null>(null)
  const [message, setMessage] = useState<{ tone: 'info' | 'error' | 'warn'; text: string } | null>(null)

  const categoriesQuery = useQuery({
    queryKey: CATEGORY_KEYS.all,
    queryFn: listCategories,
    staleTime: 15_000,
  })

  const productsQuery = useQuery({
    queryKey: PRODUCT_KEYS.in(categoryId === 'all' ? null : categoryId),
    queryFn: () => listProducts(categoryId === 'all' ? null : categoryId),
    staleTime: 15_000,
  })

  const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data])

  const sorted = useMemo(
    () => [...(productsQuery.data ?? [])].sort((a, b) => a.sort - b.sort),
    [productsQuery.data],
  )

  // The draft's product may arrive after the first render; derive it until it does.
  const pendingProduct =
    pendingDraft?.productId
      ? (sorted.find((product) => product.id === pendingDraft.productId) ?? null)
      : null
  const editing = editingState ?? pendingProduct

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return sorted
    return sorted.filter((product) =>
      [product.name_ar, product.slug, product.material, product.category?.name_ar ?? '']
        .join(' ')
        .toLowerCase()
        .includes(term),
    )
  }, [search, sorted])

  const refresh = () => queryClient.invalidateQueries({ queryKey: PRODUCT_KEYS.all })

  const remove = useMutation({
    mutationFn: (product: AdminProduct) => deleteProduct(product.id),
    onSuccess: async (_result, product) => {
      if (editing?.id === product.id || creating) closeForm()
      setPendingDelete(null)
      setMessage({ tone: 'info', text: `تم حذف "${product.name_ar}".` })
      await Promise.all([refresh(), queryClient.invalidateQueries({ queryKey: CATEGORY_KEYS.all })])
    },
    onError: (error) => setMessage({ tone: 'error', text: catalogError(error) }),
  })

  const reorder = useMutation({
    mutationFn: (ordered: { id: string; sort: number; next: number }[]) => reorderProducts(ordered),
    onSuccess: refresh,
    onError: (error) => setMessage({ tone: 'error', text: catalogError(error) }),
  })

  function closeForm() {
    setCreating(false)
    setEditing(null)
    setPendingDraft(null)
  }

  function shift(index: number, direction: -1 | 1) {
    const target = index + direction
    if (target < 0 || target >= sorted.length || reorder.isPending) return
    const next = [...sorted]
    const [row] = next.splice(index, 1)
    next.splice(target, 0, row)
    reorder.mutate(next.map((item, position) => ({ id: item.id, sort: item.sort, next: (position + 1) * 10 })))
  }

  const formOpen = creating || editing !== null

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">المنتجات</h1>
          <p className="mt-0.5 text-xs text-coal/50">
            {filtered.length} من {sorted.length} منتج · {categories.length} فئة
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <GhostButton onClick={() => void refresh()}>تحديث</GhostButton>
          <GhostButton
            tone="primary"
            disabled={categories.length === 0}
            onClick={() => {
              setEditing(null)
              setCreating(true)
              setMessage(null)
            }}
          >
            منتج جديد
          </GhostButton>
        </div>
      </div>

      {categories.length === 0 && !categoriesQuery.isPending && (
        <Note tone="warn">مفيش فئات، ومفيش منتج من غير فئة. ابدأ من قسم الفئات وأضف فئة أولًا.</Note>
      )}
      {productsQuery.isError && (
        <Note tone="error">مش قادر أجيب المنتجات. تأكد إن حسابك أدمن وإن migrations 0009 و0010 متطبقة.</Note>
      )}
      {message && <Note tone={message.tone}>{message.text}</Note>}

      <div className="grid gap-2 sm:grid-cols-[minmax(0,240px)_minmax(0,1fr)]">
        <SelectField label="الفئة" value={categoryId} onChange={setCategoryId}>
          <option value="all">كل الفئات</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name_ar} ({category.product_count})
            </option>
          ))}
        </SelectField>
        <TextField label="بحث" value={search} onChange={setSearch} placeholder="ابحث بالاسم أو الرابط أو الخامة" />
      </div>

      <div className="grid gap-4">
        <div className="border border-sand bg-white">
          {productsQuery.isPending ? (
            <p className="p-6 text-center text-xs text-coal/50">بنحمّل المنتجات…</p>
          ) : filtered.length === 0 ? (
            <p className="p-6 text-center text-xs text-coal/50">
              {sorted.length === 0 ? 'مفيش منتجات في الفئة دي.' : 'مفيش نتيجة للبحث.'}
            </p>
          ) : (
            <ul className="divide-y divide-sand">
              {sorted.map((product, index) => (
                <li key={product.id} className={`px-4 py-3 ${editing?.id === product.id ? 'bg-bone' : ''}`}>
                  {/* Narrow screens: the name gets a full row and the reorder/delete
                      actions sit underneath, so the title is never truncated to
                      a couple of letters. From sm up it is the original row. */}
                  <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setCreating(false)
                        setEditing(product)
                        setMessage(null)
                      }}
                      className="min-w-0 w-full text-start sm:flex-1"
                      aria-label={`تعديل ${product.name_ar}`}
                    >
                      <p className="truncate text-sm font-semibold">
                        {product.name_ar}
                        {!product.active && (
                          <span className="ms-2 inline-flex items-center rounded-full bg-coal/10 px-2 py-0.5 align-middle text-[9px] font-semibold text-coal/55">
                            متوقف
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-coal/45" dir="ltr">
                        {product.slug}
                      </p>
                      <p className="mt-1 text-[11px] text-coal/60">
                        {product.category?.name_ar ?? (product.category_id ? '—' : 'من غير فئة')}
                        <span className="text-coal/35">
                          {' · '}
                          {product.images.length} صورة ·{' '}
                          {product.retail_price_piasters === null
                            ? 'من غير سعر'
                            : `${(product.retail_price_piasters / 100).toLocaleString('en-US')} ج.م`}
                        </span>
                      </p>
                      {!product.category_id && (
                        <p className="mt-1 text-[11px] font-semibold text-amber-800">
                          منتج من غير فئة — عدّله واختار له فئة.
                        </p>
                      )}
                    </button>

                    <div className="flex shrink-0 items-center justify-end gap-1.5">
                      <IconButton label="لأعلى" onClick={() => shift(index, -1)} disabled={index === 0}>
                        ↑
                      </IconButton>
                      <IconButton
                        label="لأسفل"
                        onClick={() => shift(index, 1)}
                        disabled={index >= sorted.length - 1}
                      >
                        ↓
                      </IconButton>
                    </div>
                  </div>

                  {pendingDelete?.id === product.id ? (
                    <div className="mt-2 space-y-2 border border-rose-200 bg-rose-50 p-2">
                      <p className="text-[11px] leading-5 text-rose-900">
                        هيتم حذف "{product.name_ar}" وكل أصنافه (المخزون). الصور بتفضل على Google Drive. متأكد؟
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <GhostButton tone="danger" disabled={remove.isPending} onClick={() => remove.mutate(product)}>
                          تأكيد الحذف
                        </GhostButton>
                        <GhostButton onClick={() => setPendingDelete(null)}>إلغاء</GhostButton>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2 flex justify-end">
                      <GhostButton tone="danger" onClick={() => setPendingDelete(product)}>
                        حذف
                      </GhostButton>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

      </div>

      {formOpen && (
        <Modal
          title={creating ? 'منتج جديد' : 'تعديل المنتج'}
          onClose={closeForm}
        >
          <Suspense fallback={<p className="p-6 text-center text-xs text-coal/50">بنحمّل النموذج…</p>}>
            <ProductForm
              key={creating ? 'new-product' : editing?.id}
              product={creating ? null : editing}
              categories={categories}
              defaultCategoryId={categoryId === 'all' ? (categories[0]?.id ?? '') : categoryId}
              onCancel={closeForm}
              onSaved={async () => {
                setMessage({ tone: 'info', text: creating ? 'تمت إضافة المنتج.' : 'تم حفظ المنتج.' })
                closeForm()
                await Promise.all([refresh(), queryClient.invalidateQueries({ queryKey: CATEGORY_KEYS.all })])
              }}
            />
          </Suspense>
        </Modal>
      )}
    </div>
  )
}
