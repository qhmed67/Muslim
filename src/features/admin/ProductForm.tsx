import { useMemo, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import DriveUploadField from '../../components/DriveUploadField'
import { catalogError, createProduct, egpToPiasters, piastersToEgp, updateProduct } from './catalogApi'
import { buildVariantGrid, normalizeTags, productSchema, slugify, stockKey, type ProductValues } from './catalogForms'
import { GhostButton, Note, NumberField, SelectField, SwitchField, TagInput, TextAreaField, TextField } from './catalogUi'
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
const COLOR_SUGGESTIONS = ['black', 'sand', 'olive', 'rust', 'off-white', 'orange']
const DRIVE_FOLDER = 'muslim-products'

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
  const form = useForm<ProductValues>({
    resolver: zodResolver(productSchema),
    mode: 'onSubmit',
    defaultValues: {
      category_id: product?.category_id || defaultCategoryId,
      name_ar: product?.name_ar ?? '',
      slug: product?.slug ?? '',
      description_ar: product?.description_ar ?? '',
      material: product?.material ?? '',
      min_qty: product?.min_qty ?? 1,
      priceEgp: piastersToEgp(product?.retail_price_piasters ?? null) || 0,
      weightGrams: product?.weight_grams ?? 0,
      active: product?.active ?? true,
      sort: product?.sort ?? 0,
    },
  })
  const values = useWatch({ control: form.control })
  const errors = form.formState.errors

  // Tag lists and the stock grid are plain state: the tag inputs and grid cells own
  // them, and they are validated and sent with the row on submit.
  const [sizes, setSizes] = useState<string[]>(() => (product?.sizes.length ? product.sizes : DEFAULT_SIZES))
  const [colors, setColors] = useState<string[]>(() => product?.colors ?? [])
  const [handleTypes, setHandleTypes] = useState<string[]>(() => product?.handle_types ?? [])
  const [images, setImages] = useState<ProductImage[]>(() => product?.images ?? [])
  const [stock, setStock] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {}
    for (const variant of product?.product_variants ?? []) map[stockKey(variant.size, variant.color)] = variant.stock
    return map
  })
  const [slugTouched, setSlugTouched] = useState(Boolean(product?.slug))

  const cleanSizes = useMemo(() => normalizeTags(sizes, 16), [sizes])
  const cleanColors = useMemo(() => normalizeTags(colors, 40), [colors])
  const grid = useMemo(() => buildVariantGrid(cleanSizes, cleanColors), [cleanSizes, cleanColors])
  const totalStock = grid.reduce((sum, cell) => sum + (stock[stockKey(cell.size, cell.color)] ?? 0), 0)

  const save = useMutation({
    mutationFn: async (input: ProductValues) => {
      if (cleanSizes.length === 0) throw new Error('ضبط مقاس واحد على الأقل.')
      if (cleanColors.length === 0) throw new Error('ضبط لون واحد على الأقل.')

      const variants: VariantRow[] = grid.map((cell) => ({
        size: cell.size,
        color: cell.color,
        stock: stock[stockKey(cell.size, cell.color)] ?? 0,
      }))

      const payload = {
        category_id: input.category_id,
        slug: input.slug,
        name_ar: input.name_ar,
        description_ar: input.description_ar ?? '',
        material: input.material ?? '',
        min_qty: input.min_qty,
        sizes: cleanSizes,
        handle_types: normalizeTags(handleTypes, 40),
        colors: cleanColors,
        images: normalizeImages(images),
        retail_price_piasters: egpToPiasters(input.priceEgp),
        weight_grams: input.weightGrams > 0 ? input.weightGrams : null,
        active: input.active,
        sort: input.sort,
        variants,
      }
      return product ? updateProduct(product.id, payload) : createProduct(payload)
    },
    onSuccess: () => onSaved(),
  })

  const problem = save.isError ? catalogError(save.error) : null

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((input) => save.mutate(input))}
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

          <NumberField
            label="الوزن (جرام)"
            value={values.weightGrams ?? 0}
            onChange={(value) => form.setValue('weightGrams', value, { shouldValidate: true })}
            error={errors.weightGrams?.message}
            hint="وزن الشحن — سيبه صفر لو مش معروف"
            min={0}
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
          <TagInput
            label="الألوان"
            values={colors}
            onChange={setColors}
            placeholder="مثال: black"
            suggestions={COLOR_SUGGESTIONS}
            maxLength={40}
          />
          <TagInput
            label="أنواع اليد (اختياري)"
            values={handleTypes}
            onChange={setHandleTypes}
            placeholder="مثال: قصير"
            maxLength={40}
          />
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
              المخزون — مقاس × لون
            </h3>
            <span className="text-[11px] text-coal/50">
              {grid.length} صنف · إجمالي {totalStock} قطعة
            </span>
          </div>
          {cleanSizes.length === 0 || cleanColors.length === 0 ? (
            <Note>ضيف مقاس ولون على الأقل عشان يظهر جدول المخزون.</Note>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-xs">
                <caption className="sr-only">كمية المخزون لكل مقاس مع كل لون</caption>
                <thead>
                  <tr>
                    <th scope="col" className="border border-sand bg-bone px-2 py-1.5 text-start font-semibold">
                      مقاس / لون
                    </th>
                    {cleanColors.map((color) => (
                      <th
                        key={color}
                        scope="col"
                        className="border border-sand bg-bone px-2 py-1.5 text-center font-semibold"
                      >
                        {color}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {cleanSizes.map((size) => (
                    <tr key={size}>
                      <th
                        scope="row"
                        className="border border-sand bg-bone/50 px-2 py-1.5 text-start font-semibold"
                      >
                        {size}
                      </th>
                      {cleanColors.map((color) => (
                        <td key={stockKey(size, color)} className="border border-sand p-1">
                          <input
                            type="number"
                            min={0}
                            step={1}
                            inputMode="numeric"
                            dir="ltr"
                            aria-label={`مخزون ${size} — ${color}`}
                            value={stock[stockKey(size, color)] ?? 0}
                            onChange={(event) =>
                              setStock((current) => ({
                                ...current,
                                [stockKey(size, color)]: Math.max(0, Math.trunc(Number(event.target.value) || 0)),
                              }))
                            }
                            className="h-9 w-full rounded-none border border-sand bg-white px-1 text-center font-mono text-xs outline-none focus:border-coal"
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-2 text-[11px] text-coal/50">
            كل تقاطع مقاس ولون بيتسجّل صنف في product_variants، والتقاطعات اللي بتتشال من الجدول بيتم حذفها.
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

function normalizeImages(images: ProductImage[]): ProductImage[] {
  return images
    .map((image) => ({ url: image.url.trim(), alt: image.alt.trim().slice(0, 200) }))
    .filter((image) => image.url !== '')
}
