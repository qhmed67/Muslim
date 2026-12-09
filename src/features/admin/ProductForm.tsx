import { useEffect, useMemo, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import DriveUploadField from '../../components/DriveUploadField'
import { colorHex, colorLabel, slugifyColor } from '../catalog/colors'
import { useColors, useDeleteColor, useSaveColor } from '../catalog/colorsApi'
import { catalogError, createProduct, egpToPiasters, piastersToEgp, updateProduct } from './catalogApi'
import { buildVariantGrid, normalizeTags, productSchema, slugify, stockKey, type ProductValues } from './catalogForms'
import { clearProductDraft, loadProductDraft, saveProductDraft } from './productDraft'
import {
  ADMIN_INPUT_CLASS,
  ColorPickerField,
  GhostButton,
  Note,
  NumberField,
  SelectField,
  StockStatusPicker,
  SwitchField,
  TagInput,
  TextAreaField,
  TextField,
} from './catalogUi'
import type { StockStatus } from '../catalog/types'
import type { AdminCategory, AdminProduct, ProductImage, VariantRow } from './types'

/**
 * Add / edit one product. Covers every column of public.products — category_id
 * (required), slug, name_ar, description_ar, material, min_qty, sizes, handle_types,
 * colors, images, retail_price_piasters, active, sort — plus the product_variants
 * size × color stock grid.
 *
 * Photos use <DriveUploadField /> (Google Drive; the component is owned by another
 * task): one field per image slot, because products.images is a [{ url, alt }] array
 * and a file that another product may still reference must never be deleted here.
 */

const DEFAULT_SIZES = ['S', 'M', 'L', 'XL']
const DRIVE_FOLDER = 'muslim-products'

const FIELD_LABELS: Partial<Record<keyof ProductValues, string>> = {
  category_id: 'الفئة',
  name_ar: 'اسم المنتج',
  slug: 'الرابط المختصر (slug)',
  description_ar: 'الوصف',
  material: 'الخامة',
  min_qty: 'أقل كمية',
  priceEgp: 'السعر',
  sort: 'الترتيب',
}

export default function ProductForm({
  product,
  categories,
  defaultCategoryId,
  onSaved,
  onCancel,
}: {
  product: AdminProduct | null
  categories: AdminCategory[]
  defaultCategoryId: string
  onSaved: () => void | Promise<void>
  onCancel: () => void
}) {
  // A same-tab Google redirect reloads this page; the draft brings the form back.
  const draft = useMemo(() => loadProductDraft(product?.id ?? null), [product?.id])
  const defaults: ProductValues = {
    category_id: product?.category_id || defaultCategoryId,
    name_ar: product?.name_ar ?? '',
    slug: product?.slug ?? '',
    description_ar: product?.description_ar ?? '',
    material: product?.material ?? '',
    min_qty: product?.min_qty ?? 1,
    priceEgp: piastersToEgp(product?.retail_price_piasters ?? null) || 0,
    active: product?.active ?? true,
    sort: product?.sort ?? 0,
  }
  const form = useForm<ProductValues>({
    resolver: zodResolver(productSchema),
    mode: 'onSubmit',
    defaultValues: draft ? { ...defaults, ...draft.values } : defaults,
  })
  const values = useWatch({ control: form.control })
  const errors = form.formState.errors

  // Tag lists and the stock grid are plain state: the tag inputs and grid cells own
  // them, and they are validated and sent with the row on submit.
  const [sizes, setSizes] = useState<string[]>(() => draft?.sizes ?? (product?.sizes.length ? product.sizes : DEFAULT_SIZES))
  const [colors, setColors] = useState<string[]>(() => draft?.colors ?? product?.colors ?? [])
  const [images, setImages] = useState<ProductImage[]>(() => draft?.images ?? product?.images ?? [])
  // Availability, not a count: the owner answers "is it there?" and the database keeps
  // the number the checkout needs. Anything with no recorded status starts available.
  const [stock, setStock] = useState<Record<string, StockStatus>>(() => {
    if (draft) return draft.stock
    const map: Record<string, StockStatus> = {}
    for (const variant of product?.product_variants ?? []) {
      map[stockKey(variant.size, variant.color)] = statusOf(variant)
    }
    return map
  })
  const [slugTouched, setSlugTouched] = useState(Boolean(product?.slug))
  const [newColorName, setNewColorName] = useState('')
  const [colorFormOpen, setColorFormOpen] = useState(false)
  const knownColors = useColors().data ?? []
  const deleteColor = useDeleteColor()
  const [newColorHex, setNewColorHex] = useState('#5B6341')
  const [colorError, setColorError] = useState<string | null>(null)
  const [colorNotice, setColorNotice] = useState<string | null>(null)
  const [blockedColor, setBlockedColor] = useState<{ key: string; message: string } | null>(null)
  const [missingFields, setMissingFields] = useState<string[]>([])
  const [freeShipping, setFreeShipping] = useState<boolean>(() => draft?.freeShipping ?? product?.free_shipping ?? false)
  const saveColor = useSaveColor()

  // Keep the draft current on every edit, so the redirect for a Drive photo can
  // come back to this exact state even if the admin never presses anything else.
  useEffect(() => {
    saveProductDraft({
      productId: product?.id ?? null,
      values: values as Partial<ProductValues>,
      sizes,
      colors,
      images,
      stock,
      freeShipping,
    })
  }, [values, sizes, colors, images, stock, freeShipping, product?.id])

  async function removeColor(key: string, force = false) {
    setColorError(null)
    setColorNotice(null)
    try {
      await deleteColor.mutateAsync({ key, force })
      setBlockedColor(null)
      setColorNotice('تم حذف اللون من القائمة.')
    } catch (error) {
      const message = error instanceof Error ? error.message : catalogError(error)
      setColorError(message)
      setBlockedColor({ key, message })
    }
  }

  async function addColor() {
    setColorError(null)
    const name = newColorName.trim() || colorLabel(newColorHex)
    // Same Arabic name = the same colour: reuse its key instead of storing a twin.
    const existing = knownColors.find(
      (color) => color.label.trim().toLowerCase() === name.toLowerCase(),
    )
    const key = existing?.key ?? (slugifyColor(name) || `c-${newColorHex.replace('#', '').toLowerCase()}`)
    try {
      if (!existing) await saveColor.mutateAsync({ name_ar: name, hex: newColorHex, key })
      setColors((current) => (current.includes(key) ? current : [...current, key]))
      setNewColorName('')
      setColorFormOpen(false)
    } catch (error) {
      setColorError(catalogError(error))
    }
  }

  const cleanSizes = useMemo(() => normalizeTags(sizes, 16), [sizes])
  const cleanColors = useMemo(() => normalizeTags([...new Set(colors)], 40), [colors])
  const grid = useMemo(() => buildVariantGrid(cleanSizes, cleanColors), [cleanSizes, cleanColors])
  // Stock belongs to the size: every colour of one size shares it (0018 keeps
  // the rows in sync). The matrix is therefore shown as one row per size.
  const sizeStatus = (size: string): StockStatus => {
    const list = cleanColors.map((color) => stock[stockKey(size, color)] ?? 'available')
    if (list.includes('available')) return 'available'
    if (list.includes('limited')) return 'limited'
    return 'out'
  }
  function setSizeStatus(size: string, status: StockStatus) {
    setStock((current) => {
      const next = { ...current }
      for (const color of cleanColors) next[stockKey(size, color)] = status
      return next
    })
  }
  const availableSizes = cleanSizes.filter((size) => sizeStatus(size) !== 'out').length

  const save = useMutation({
    mutationFn: async (input: ProductValues) => {
      if (cleanSizes.length === 0) throw new Error('ضبط مقاس واحد على الأقل.')
      if (cleanColors.length === 0) throw new Error('ضبط لون واحد على الأقل.')

      const variants: VariantRow[] = grid.map((cell) => ({
        size: cell.size,
        color: cell.color,
        // Kept for the sync comparison only; the trigger derives the count from the
        // status, so the value here is never written to the row.
        stock: 0,
        stock_status: sizeStatus(cell.size),
      }))

      const payload = {
        category_id: input.category_id,
        slug: input.slug,
        name_ar: input.name_ar,
        description_ar: input.description_ar ?? '',
        material: input.material ?? '',
        min_qty: input.min_qty,
        sizes: cleanSizes,
        colors: cleanColors,
        images: normalizeImages(images),
        retail_price_piasters: egpToPiasters(input.priceEgp),
        free_shipping: freeShipping,
        active: input.active,
        sort: input.sort,
        variants,
      }
      return product ? updateProduct(product.id, payload) : createProduct(payload)
    },
    onSuccess: () => {
      clearProductDraft()
      onSaved()
    },
  })

  const problem = save.isError ? catalogError(save.error) : null

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit(
        (input) => {
          setMissingFields([])
          save.mutate(input)
        },
        (errors) => {
          const names = Object.keys(errors) as Array<keyof ProductValues>
          setMissingFields(names.map((name) => FIELD_LABELS[name] ?? name))
          const first = names[0]
          if (first) form.setFocus(first, { shouldSelect: true })
        },
      )}
      aria-label={product ? `تعديل ${product.name_ar}` : 'منتج جديد'}
      className="space-y-4 border border-sand bg-white lg:sticky lg:top-24"
    >
      <div className="flex items-center justify-between gap-3 border-b border-sand px-4 py-3">
        <h2 className="text-[10px] font-semibold uppercase tracking-[0.18em] text-coal/45">
          {product ? 'تعديل منتج' : 'منتج جديد'}
        </h2>
        <GhostButton onClick={onCancel}>إغلاق</GhostButton>
      </div>

      <div className="space-y-4 px-4">
        {missingFields.length > 0 && (
          <Note tone="error">راجع الحقول دي: {missingFields.join('، ')}.</Note>
        )}
        {problem && <Note tone="error">{problem}</Note>}
        {!product && categories.length === 0 && (
          <Note tone="warn">
            مفيش فئات بعد. ضيف فئة من قسم الفئات — المنتج بيتسجّل بس جوه فئة، وقاعدة البيانات بترفض أي منتج
            من غير فئة.
          </Note>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="الفئة (مطلوبة)"
            value={values.category_id ?? ''}
            onChange={(value) => form.setValue('category_id', value, { shouldValidate: true })}
            error={errors.category_id?.message}
          >
            <option value="">— اختار الفئة —</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name_ar}
                {category.active ? '' : ' (متوقفة)'}
              </option>
            ))}
          </SelectField>

          <TextField
            label="اسم المنتج (عربي)"
            value={values.name_ar ?? ''}
            onChange={(value) => {
              form.setValue('name_ar', value)
              if (!slugTouched) {
                const suggestion = slugify(value)
                if (suggestion) form.setValue('slug', suggestion)
              }
            }}
            error={errors.name_ar?.message}
          />

          <TextField
            label="الرابط المختصر (slug)"
            value={values.slug ?? ''}
            onChange={(value) => {
              setSlugTouched(true)
              form.setValue('slug', value.trim().toLowerCase(), { shouldValidate: true })
            }}
            error={errors.slug?.message}
            hint="حروف إنجليزية صغيرة وأرقام وشرطات، ولازم يكون مختلف عن باقي المنتجات."
            ltr
          />

          <TextField
            label="الخامة (اختياري)"
            value={values.material ?? ''}
            onChange={(value) => form.setValue('material', value)}
            error={errors.material?.message}
          />

          <NumberField
            label="السعر (جنيه)"
            value={values.priceEgp ?? 0}
            onChange={(value) => form.setValue('priceEgp', value, { shouldValidate: true })}
            error={errors.priceEgp?.message}
            hint="بيتخزن قروش: ×100"
            min={0}
          />

          <SwitchField
            label="الشحن مجاني على المنتج ده"
            hint="مش هيتحسب عليه شحن ولا وزن في الطلب"
            checked={freeShipping}
            onChange={setFreeShipping}
          />

          <NumberField
            label="أقل كمية للطلب"
            value={values.min_qty ?? 1}
            onChange={(value) => form.setValue('min_qty', value, { shouldValidate: true })}
            error={errors.min_qty?.message}
            min={1}
          />

          <NumberField
            label="الترتيب (sort)"
            value={values.sort ?? 0}
            onChange={(value) => form.setValue('sort', value, { shouldValidate: true })}
            error={errors.sort?.message}
            min={0}
          />

          <div className="self-end">
            <SwitchField
              label="نشط"
              hint="يظهر في المتجر"
              checked={values.active ?? true}
              onChange={(checked) => form.setValue('active', checked)}
            />
          </div>

          <div className="sm:col-span-2">
            <TextAreaField
              label="الوصف (عربي، اختياري)"
              value={values.description_ar ?? ''}
              onChange={(value) => form.setValue('description_ar', value)}
              error={errors.description_ar?.message}
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <TagInput
            label="المقاسات"
            values={sizes}
            onChange={setSizes}
            placeholder="مثال: L"
            suggestions={DEFAULT_SIZES}
            maxLength={16}
          />
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold">الألوان</p>
              <button
                type="button"
                onClick={() => setColorFormOpen((open) => !open)}
                className="text-[11px] underline underline-offset-4"
              >
                {colorFormOpen ? 'إلغاء' : 'لون جديد'}
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {colors.length === 0 && <p className="text-[11px] text-coal/45">اختار لون واحد على الأقل.</p>}
              {colors.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setColors((current) => current.filter((item) => item !== key))}
                  aria-label={`حذف ${colorLabel(key)}`}
                  className="inline-flex items-center gap-1.5 border border-sand bg-bone px-2 py-1 text-[11px] font-semibold transition-colors hover:border-rose-300 hover:text-rose-700 disabled:opacity-40"
                >
                  <span
                    aria-hidden="true"
                    className="h-3 w-3 rounded-full ring-1 ring-black/10"
                    style={{ backgroundColor: colorHex(key) }}
                  />
                  {colorLabel(key)}
                  <span aria-hidden="true" className="text-coal/40">×</span>
                </button>
              ))}
            </div>

            <select
              aria-label="ضيف لون موجود"
              value=""
              onChange={(event) => {
                const key = event.target.value
                if (key) setColors((current) => (current.includes(key) ? current : [...current, key]))
              }}
              className={ADMIN_INPUT_CLASS}
            >
              <option value="">ضيف لون موجود…</option>
              {knownColors
                .filter((color) => !colors.includes(color.key))
                .map((color) => (
                  <option key={color.key} value={color.key}>{color.label}</option>
                ))}
            </select>

            {knownColors.length > 0 && (
              <details className="border border-sand bg-white px-2 py-1.5 text-[11px]">
                <summary className="cursor-pointer text-coal/55">
                  إدارة الألوان ({knownColors.length})
                </summary>
                <ul className="mt-2 grid gap-1">
                  {knownColors.map((entry) => (
                    <li key={entry.key} className="flex items-center gap-2 border border-sand px-2 py-1">
                      <span
                        aria-hidden="true"
                        className="h-3 w-3 shrink-0 rounded-full ring-1 ring-black/10"
                        style={{ backgroundColor: entry.hex }}
                      />
                      <span className="min-w-0 flex-1 truncate">{entry.label}</span>
                      <button
                        type="button"
                        onClick={() => void removeColor(entry.key)}
                        disabled={deleteColor.isPending || colors.includes(entry.key)}
                        title={colors.includes(entry.key) ? 'موجود في المنتج ده' : undefined}
                        aria-label={`حذف ${entry.label}`}
                        className="text-rose-700 disabled:opacity-30"
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              </details>
            )}

            {blockedColor && (
              <div className="border border-amber-300 bg-amber-50 px-2 py-1.5 text-[11px] leading-5 text-amber-900">
                <p>لو حذفته برضه، المنتجات هتفضل بكود اللون من غير اسم أو لون معروف.</p>
                <button
                  type="button"
                  onClick={() => void removeColor(blockedColor.key, true)}
                  disabled={deleteColor.isPending}
                  className="mt-1.5 border border-amber-400 bg-white px-3 py-1 font-semibold disabled:opacity-40"
                >
                  احذفه برضه
                </button>
              </div>
            )}

            {(colorError || colorNotice) && (
              <p className={`text-[11px] ${colorError ? 'text-red-700' : 'text-green-700'}`}>
                {colorError ?? colorNotice}
              </p>
            )}

            {colorFormOpen && (
              <div className="grid gap-2 border border-dashed border-sand p-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
                <ColorPickerField value={newColorHex} onChange={setNewColorHex} label="اللون" hint="منتقي اللون + الكود" />
                <TextField label="اسم اللون" value={newColorName} onChange={setNewColorName} placeholder="أزرق سماوي" />
                <GhostButton type="button" onClick={() => void addColor()} disabled={saveColor.isPending}>
                  {saveColor.isPending ? 'بيضيف…' : 'ضيف اللون'}
                </GhostButton>
              </div>
            )}
          </div>
        </div>

        <section>
          <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-coal/45">
            صور المنتج (Google Drive)
          </h3>
          <div className="space-y-3">
            {images.map((image, index) => (
              <div key={`${image.url}-${index}`} className="space-y-2 border border-sand bg-bone/40 p-3">
                <DriveUploadField
                  label={`صورة ${index + 1}`}
                  value={image.url}
                  alt={image.alt}
                  onChange={(url) =>
                    setImages((current) => {
                      const next = [...current]
                      if (url === null) next.splice(index, 1)
                      else next[index] = { url, alt: next[index]?.alt ?? '' }
                      return next
                    })
                  }
                  folderName={DRIVE_FOLDER}
                />
                <TextField
                  label="النص البديل (alt)"
                  value={image.alt}
                  onChange={(alt) =>
                    setImages((current) =>
                      current.map((item, position) => (position === index ? { ...item, alt } : item)),
                    )
                  }
                  hint="بيقرأه قارئ الشاشة وبيساعد في نتايج البحث."
                />
              </div>
            ))}
            <div className="border border-dashed border-sand p-3">
              <DriveUploadField
                label={images.length === 0 ? 'أضف صورة' : `صورة ${images.length + 1}`}
                value={null}
                onChange={(url) => {
                  if (url) setImages((current) => [...current, { url, alt: '' }])
                }}
                folderName={DRIVE_FOLDER}
                deleteOnRemove
              />
            </div>
          </div>
        </section>

        <section>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.18em] text-coal/45">
              المخزون — مقاس
            </h3>
            <span className="text-[11px] text-coal/50">
              {cleanSizes.length} مقاس · {availableSizes} متاح
            </span>
          </div>
          {cleanSizes.length === 0 || cleanColors.length === 0 ? (
            <Note>ضيف مقاس ولون على الأقل عشان يظهر جدول المخزون.</Note>
          ) : (
            <table className="w-full border-collapse text-xs">
              <caption className="sr-only">حالة توفر كل مقاس</caption>
              <thead>
                <tr>
                  <th scope="col" className="border border-sand bg-bone px-2 py-1.5 text-start font-semibold">
                    المقاس
                  </th>
                  <th scope="col" className="border border-sand bg-bone px-2 py-1.5 text-start font-semibold">
                    التوفر (لكل الألوان)
                  </th>
                </tr>
              </thead>
              <tbody>
                {cleanSizes.map((size) => (
                  <tr key={size}>
                    <th
                      scope="row"
                      className="w-16 border border-sand bg-bone/50 px-2 py-1.5 text-start font-semibold"
                    >
                      {size}
                    </th>
                    <td className="border border-sand p-1">
                      <StockStatusPicker
                        label={`المقاس ${size}`}
                        value={sizeStatus(size)}
                        onChange={(next) => setSizeStatus(size, next)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="mt-2 text-[11px] text-coal/50">
            المخزون لكل مقاس، وكل ألوان المقاس بتشترك فيه. الألوان وصف للقطعة، مش مخزون تاني.
          </p>
        </section>
      </div>

      <div className="flex flex-wrap gap-2 border-t border-sand px-4 py-3">
        <GhostButton tone="primary" type="submit" disabled={save.isPending || categories.length === 0}>
          {save.isPending ? 'بيحفظ…' : product ? 'حفظ المنتج' : 'إضافة المنتج'}
        </GhostButton>
        <GhostButton onClick={onCancel} disabled={save.isPending}>
          إلغاء
        </GhostButton>
      </div>
    </form>
  )
}

/** Old rows only carry a count; derive the status so the grid still opens sensibly. */
function statusOf(variant: { stock: number; stock_status?: string | null }): StockStatus {
  if (variant.stock_status === 'available' || variant.stock_status === 'limited' || variant.stock_status === 'out') {
    return variant.stock_status
  }
  if (variant.stock <= 0) return 'out'
  return variant.stock <= 3 ? 'limited' : 'available'
}

function normalizeImages(images: ProductImage[]): ProductImage[] {
  return images
    .map((image) => ({ url: image.url.trim(), alt: image.alt.trim().slice(0, 200) }))
    .filter((image) => image.url !== '')
}
