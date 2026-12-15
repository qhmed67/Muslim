import { useEffect, useMemo, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import DriveUploadField from '../../components/DriveUploadField'
import { colorHex, colorLabel, slugifyColor } from '../catalog/colors'
import { STOCK_STATUS_LABEL, useColors, useDeleteColor, useSaveColor } from '../catalog/colorsApi'
import { catalogError, createProduct, egpToPiasters, piastersToEgp, updateProduct } from './catalogApi'
import { buildVariantGrid, normalizeTags, productSchema, slugify, type ProductValues } from './catalogForms'
import { clearProductDraft, loadProductDraft, saveProductDraft } from './productDraft'
import {
  ColorPickerField,
  GhostButton,
  Note,
  NumberField,
  PaletteColorSelect,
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
  const initialColors = draft?.colors ?? product?.colors ?? []
  const [sizes, setSizes] = useState<string[]>(() => draft?.sizes ?? (product?.sizes.length ? product.sizes : DEFAULT_SIZES))
  const [colors, setColors] = useState<string[]>(() => initialColors)
  // Legacy photos have no colour: assign them in order so black's photo stays
  // with black, the next with the next colour, extras with the last colour.
  const [images, setImages] = useState<ProductImage[]>(() => {
    const base = draft?.images ?? product?.images ?? []
    return base.map((image, index) => ({
      ...image,
      color:
        image.color ??
        (initialColors.length > 0 ? initialColors[Math.min(index, initialColors.length - 1)] : undefined),
    }))
  })
  const [multiColor, setMultiColor] = useState<boolean>(() => draft?.multiColor ?? initialColors.length > 1)
  // Colour entries start collapsed (except a lone colour, which opens so its
  // photo field is right there). The open state round-trips through the draft.
  const [openColors, setOpenColors] = useState<Record<string, boolean>>(() => {
    if (draft?.openColors) return draft.openColors
    return initialColors.length === 1 ? { [initialColors[0]]: true } : {}
  })
  // Availability per colour, applied to every size of that colour on save.
  const [colorAvailability, setColorAvailability] = useState<Record<string, StockStatus>>(() => {
    if (draft?.colorAvailability) return draft.colorAvailability
    const rank: Record<StockStatus, number> = { out: 0, limited: 1, available: 2 }
    const map: Record<string, StockStatus> = {}
    for (const variant of product?.product_variants ?? []) {
      const status = statusOf(variant)
      const current = map[variant.color]
      if (!current || rank[status] > rank[current]) map[variant.color] = status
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
  const [splitColorCards, setSplitColorCards] = useState<boolean>(
    () => draft?.splitColorCards ?? product?.split_color_cards ?? true,
  )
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
      colorAvailability,
      multiColor,
      openColors,
      splitColorCards,
      freeShipping,
    })
  }, [values, sizes, colors, images, colorAvailability, multiColor, openColors, splitColorCards, freeShipping, product?.id])

  function setColorStatus(key: string, status: StockStatus) {
    setColorAvailability((current) => ({ ...current, [key]: status }))
  }

  function replaceColorKey(oldKey: string, newKey: string) {
    if (oldKey === newKey) return
    setColors((current) => current.map((key) => (key === oldKey ? newKey : key)))
    setImages((current) => current.map((image) => (image.color === oldKey ? { ...image, color: newKey } : image)))
    setColorAvailability((current) => {
      const next = { ...current }
      const status = next[oldKey]
      delete next[oldKey]
      if (status) next[newKey] = status
      return next
    })
    setOpenColors((current) => {
      const next = { ...current }
      const wasOpen = next[oldKey]
      delete next[oldKey]
      if (wasOpen) next[newKey] = true
      return next
    })
  }

  function addExistingColor(key: string) {
    if (!key || colors.includes(key)) return
    setColors((current) => [...current, key])
    setColorAvailability((current) => ({ ...current, [key]: current[key] ?? 'available' }))
    setOpenColors((current) => ({ ...current, [key]: true }))
  }

  function removeColorEntry(key: string) {
    if (colors.length <= 1) return
    setColors((current) => current.filter((item) => item !== key))
    setImages((current) => current.filter((image) => image.color !== key))
    setColorAvailability((current) => {
      const next = { ...current }
      delete next[key]
      return next
    })
    setOpenColors((current) => {
      const next = { ...current }
      delete next[key]
      return next
    })
  }

  function setMultiColorMode(next: boolean) {
    setMultiColor(next)
    if (!next && colors.length > 1) {
      const first = colors[0]
      setColors([first])
      setImages((current) => current.filter((image) => image.color === first))
    }
  }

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
      if (!multiColor && colors.length === 1) {
        // Single-colour product: a new colour replaces the current one.
        replaceColorKey(colors[0], key)
      } else {
        setColors((current) => (current.includes(key) ? current : [...current, key]))
        setColorAvailability((current) => ({ ...current, [key]: current[key] ?? 'available' }))
        setOpenColors((current) => ({ ...current, [key]: true }))
      }
      setNewColorName('')
      setColorFormOpen(false)
    } catch (error) {
      setColorError(catalogError(error))
    }
  }

  const cleanSizes = useMemo(() => normalizeTags(sizes, 16), [sizes])
  // Drive layout: MUSLIM / <category> / <product>, files named <product> — <colour>.
  const categoryName =
    categories.find((category) => category.id === (values.category_id ?? ''))?.name_ar?.trim() || 'بدون فئة'
  const productFolderName = values.name_ar?.trim() || values.slug?.trim() || 'منتج جديد'
  const photoFolderPath = ['MUSLIM', categoryName, productFolderName]
  const cleanColors = useMemo(() => normalizeTags([...new Set(colors)], 40), [colors])
  const grid = useMemo(() => buildVariantGrid(cleanSizes, cleanColors), [cleanSizes, cleanColors])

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
        stock_status: colorAvailability[cell.color] ?? 'available',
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
        split_color_cards: splitColorCards,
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

          <SwitchField
            label="تقسيم الكرت حسب اللون"
            hint="لو لا، المنتج بيظهر في كرت واحد بكل ألوانه."
            checked={splitColorCards}
            onChange={setSplitColorCards}
          />

          <div className="sm:col-span-2">
            <TextAreaField
              label="الوصف (عربي، اختياري)"
              value={values.description_ar ?? ''}
              onChange={(value) => form.setValue('description_ar', value)}
              error={errors.description_ar?.message}
            />
          </div>
        </div>

        <TagInput
          label="المقاسات"
          values={sizes}
          onChange={setSizes}
          placeholder="مثال: L"
          suggestions={DEFAULT_SIZES}
          maxLength={16}
        />

        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.18em] text-coal/45">
              ألوان المنتج
            </h3>
            <button
              type="button"
              onClick={() => setColorFormOpen((open) => !open)}
              className="text-[11px] underline underline-offset-4"
            >
              {colorFormOpen ? 'إلغاء' : 'لون جديد'}
            </button>
          </div>

          <SwitchField
            label="نفس المنتج بألوان مختلفة؟"
            hint="لو لا، المنتج له لون واحد. لو آه، كل لون ليه صورته وتوافره."
            checked={multiColor}
            onChange={setMultiColorMode}
          />

          {colors.length === 0 && (
            <PaletteColorSelect
              ariaLabel="لون المنتج"
              placeholder="اختار لون المنتج…"
              value=""
              options={knownColors}
              onChange={addExistingColor}
            />
          )}

          {colors.length > 0 && (
            <div className="divide-y divide-sand border border-sand bg-white">
              {colors.map((key) => {
                const open = openColors[key] ?? false
                const status = colorAvailability[key] ?? 'available'
                const hasPhoto = images.some((image) => image.color === key)
                return (
                  <div key={key}>
                    <button
                      type="button"
                      onClick={() => setOpenColors((current) => ({ ...current, [key]: !open }))}
                      aria-expanded={open}
                      aria-label={`لون ${colorLabel(key)}`}
                      className="flex w-full items-center gap-2 px-3 py-2.5 text-start"
                    >
                      <span
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0 rounded-full ring-1 ring-black/10"
                        style={{ backgroundColor: colorHex(key) }}
                      />
                      <span className="min-w-0 flex-1 truncate text-xs font-semibold">{colorLabel(key)}</span>
                      {!hasPhoto && <span className="text-[10px] text-coal/45">بدون صورة</span>}
                      <span
                        className={`text-[10px] font-semibold ${
                          status === 'available' ? 'text-green-700' : status === 'limited' ? 'text-amber-700' : 'text-red-700'
                        }`}
                      >
                        {STOCK_STATUS_LABEL[status]}
                      </span>
                      <span
                        aria-hidden="true"
                        className={`inline-block transition-transform ${open ? 'rotate-180' : ''}`}
                      >
                        ▾
                      </span>
                    </button>

                    {open && (
                      <div className="space-y-3 border-t border-sand bg-bone/40 p-3">
                        {!multiColor ? (
                          <PaletteColorSelect
                            ariaLabel="لون المنتج"
                            value={key}
                            options={[
                              ...(knownColors.some((color) => color.key === key)
                                ? []
                                : [{ key, label: colorLabel(key), hex: colorHex(key) }]),
                              ...knownColors,
                            ]}
                            onChange={(next) => replaceColorKey(key, next)}
                          />
                        ) : (
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => removeColorEntry(key)}
                              disabled={colors.length <= 1}
                              aria-label={`حذف ${colorLabel(key)}`}
                              className="text-[11px] font-semibold text-rose-700 disabled:opacity-30"
                            >
                              حذف اللون
                            </button>
                          </div>
                        )}

                        <div>
                          <p className="mb-1.5 text-[11px] font-semibold">التوفر</p>
                          <StockStatusPicker
                            label={`توفر لون ${colorLabel(key)}`}
                            value={status}
                            onChange={(next) => setColorStatus(key, next)}
                          />
                        </div>

                        {images
                          .map((image, index) => ({ image, index }))
                          .filter(({ image }) => image.color === key)
                          .map(({ image, index }) => (
                            <div key={`${image.url}-${index}`} className="space-y-2">
                              <DriveUploadField
                                label={`صورة ${index + 1} — ${colorLabel(key)}`}
                                value={image.url}
                                alt={image.alt}
                                onChange={(url) =>
                                  setImages((current) => {
                                    const next = [...current]
                                    if (url === null) next.splice(index, 1)
                                    else next[index] = { ...next[index], url }
                                    return next
                                  })
                                }
                                folderPath={photoFolderPath}
                                fileBaseName={`${productFolderName} — ${colorLabel(key)}`}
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

                        <DriveUploadField
                          label={`أضف صورة المنتج المطابقة للون — ${colorLabel(key)}`}
                          value={null}
                          onChange={(url) => {
                            if (url) setImages((current) => [...current, { url, alt: '', color: key }])
                          }}
                          folderPath={photoFolderPath}
                                fileBaseName={`${productFolderName} — ${colorLabel(key)}`}
                          deleteOnRemove
                        />
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          {multiColor && (
            <PaletteColorSelect
              ariaLabel="ضيف لون موجود"
              placeholder="ضيف لون موجود…"
              value=""
              options={knownColors.filter((color) => !colors.includes(color.key))}
              onChange={addExistingColor}
            />
          )}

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
    .map((image) => ({
      url: image.url.trim(),
      alt: image.alt.trim().slice(0, 200),
      ...(image.color ? { color: image.color } : {}),
    }))
    .filter((image) => image.url !== '')
}
