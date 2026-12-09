import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { GhostButton, IconButton, Modal, Note, NumberField, SelectField, SwitchField, TextField } from './catalogUi'
import { categorySchema, slugify, type CategoryValues } from './catalogForms'
import {
  catalogError,
  createCategory,
  deleteCategory,
  listCategories,
  reorderCategories,
  updateCategory,
} from './catalogApi'
import { CATEGORY_KEYS } from './keys'
import type { AdminCategory } from './types'

/**
 * Category management: list, add, edit, delete, reorder by `sort` — plus the owner's
 * rule that every category holds products. Deleting a category that still has
 * products is refused in Arabic, with a reassignment picker (move its products to
 * another category, then delete) so nothing is ever orphaned.
 */

const EMPTY: CategoryValues = { name_ar: '', slug: '', sort: 0, active: true }

export default function CategoriesSection() {
  const queryClient = useQueryClient()
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [slugTouched, setSlugTouched] = useState(false)
  const [message, setMessage] = useState<{ tone: 'info' | 'error' | 'warn'; text: string } | null>(null)
  const [pendingDelete, setPendingDelete] = useState<AdminCategory | null>(null)
  const [moveTarget, setMoveTarget] = useState('')

  const form = useForm<CategoryValues>({
    resolver: zodResolver(categorySchema),
    defaultValues: EMPTY,
    mode: 'onSubmit',
  })
  const setValue = form.setValue
  const values = useWatch({ control: form.control })

  const categoriesQuery = useQuery({
    queryKey: CATEGORY_KEYS.all,
    queryFn: listCategories,
    staleTime: 15_000,
  })

  const rows = useMemo(
    () => [...(categoriesQuery.data ?? [])].sort((a, b) => a.sort - b.sort),
    [categoriesQuery.data],
  )

  const refresh = () => queryClient.invalidateQueries({ queryKey: CATEGORY_KEYS.all })

  function fill(category: AdminCategory | null) {
    form.reset(category ? { name_ar: category.name_ar, slug: category.slug, sort: category.sort, active: category.active } : { ...EMPTY, sort: (rows.at(-1)?.sort ?? 0) + 10 })
    setEditingId(category?.id ?? null)
    setFormOpen(true)
    setSlugTouched(Boolean(category))
    setMessage(null)
  }

  const save = useMutation({
    mutationFn: (data: CategoryValues) => (editingId ? updateCategory(editingId, data) : createCategory(data)),
    onSuccess: async (category) => {
      setEditingId(category.id)
      setSlugTouched(true)
      setMessage({ tone: 'info', text: editingId ? 'تم حفظ الفئة.' : `تمت إضافة "${category.name_ar}".` })
      setFormOpen(false)
      await refresh()
    },
    onError: (error) => setMessage({ tone: 'error', text: catalogError(error) }),
  })

  const remove = useMutation({
    mutationFn: ({ category, moveTo }: { category: AdminCategory; moveTo: string | null }) =>
      deleteCategory(category.id, moveTo),
    onSuccess: async (result, { category, moveTo }) => {
      if (result.ok) {
        if (editingId === category.id) fill(null)
        setPendingDelete(null)
        setMoveTarget('')
        setMessage({ tone: 'info', text: moveTo ? 'تم نقل المنتجات وحذف الفئة.' : 'تم حذف الفئة.' })
      } else {
        setPendingDelete(category)
        setMessage({
          tone: 'warn',
          text:
            result.error === 'category_not_empty'
              ? `الفئة "${category.name_ar}" فيها ${result.productCount} منتج. مش ممكن تنحذف وهي مش فاضية — انقل المنتجات لفئة تانية أو امسحهم الأول.`
              : 'مش قادر يحذف الفئة دي.',
        })
      }
      await refresh()
    },
    onError: (error) => setMessage({ tone: 'error', text: catalogError(error) }),
  })

  const reorder = useMutation({
    mutationFn: (ordered: { id: string; sort: number; next: number }[]) => reorderCategories(ordered),
    onSuccess: refresh,
    onError: (error) => setMessage({ tone: 'error', text: catalogError(error) }),
  })

  function shift(index: number, direction: -1 | 1) {
    const target = index + direction
    if (target < 0 || target >= rows.length || reorder.isPending) return
    const next = [...rows]
    const [row] = next.splice(index, 1)
    next.splice(target, 0, row)
    reorder.mutate(next.map((item, position) => ({ id: item.id, sort: item.sort, next: (position + 1) * 10 })))
  }

  const errors = form.formState.errors

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">الفئات</h1>
          <p className="mt-0.5 text-xs text-coal/50">{rows.length} فئة · كل منتج لازم يكون جوه فئة</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <GhostButton onClick={() => void refresh()}>تحديث</GhostButton>
          <GhostButton tone="primary" onClick={() => fill(null)}>
            فئة جديدة
          </GhostButton>
        </div>
      </div>

      {categoriesQuery.isError && (
        <Note tone="error">مش قادر أجيب الفئات. تأكد إن حسابك أدمن وإن migrations 0009 و0010 متطبقة.</Note>
      )}
      {message && <Note tone={message.tone}>{message.text}</Note>}

      <div className="grid gap-4">
        <div className="border border-sand bg-white">
          {categoriesQuery.isPending ? (
            <p className="p-6 text-center text-xs text-coal/50">بنحمّل الفئات…</p>
          ) : rows.length === 0 ? (
            <p className="p-6 text-center text-xs text-coal/50">مفيش فئات. ضيف أول فئة عشان تقدر تضيف منتجات.</p>
          ) : (
            <ul className="divide-y divide-sand">
              {rows.map((category, index) => (
                <li key={category.id} className={`px-4 py-3 ${editingId === category.id ? 'bg-bone' : ''}`}>
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => fill(category)}
                      className="min-w-0 flex-1 text-start"
                      aria-label={`تعديل ${category.name_ar}`}
                    >
                      <p className="truncate text-sm font-semibold">
                        {category.name_ar}
                        {!category.active && (
                          <span className="ms-2 inline-flex items-center rounded-full bg-coal/10 px-2 py-0.5 align-middle text-[9px] font-semibold text-coal/55">
                            متوقفة
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-coal/45" dir="ltr">
                        {category.slug}
                      </p>
                      <p className="mt-1 text-[11px] text-coal/60">
                        {category.product_count > 0 ? (
                          <span className="font-semibold text-coal">{category.product_count} منتج</span>
                        ) : (
                          <span className="font-semibold text-amber-800">فاضية — كل فئة المفروض فيها منتجات</span>
                        )}
                        <span className="text-coal/35"> · ترتيب {category.sort}</span>
                      </p>
                    </button>

                    <div className="flex shrink-0 items-center justify-end gap-1.5">
                      <IconButton label="لأعلى" onClick={() => shift(index, -1)} disabled={index === 0}>
                        ↑
                      </IconButton>
                      <IconButton label="لأسفل" onClick={() => shift(index, 1)} disabled={index >= rows.length - 1}>
                        ↓
                      </IconButton>
                      <GhostButton tone="danger" onClick={() => setPendingDelete(category)}>
                        حذف
                      </GhostButton>
                    </div>
                  </div>

                  {pendingDelete?.id === category.id && (
                    <div className="mt-2 space-y-2 border border-rose-200 bg-rose-50 p-2">
                      <p className="text-[11px] leading-5 text-rose-900">
                        {category.product_count > 0
                          ? `الفئة فيها ${category.product_count} منتج. مش ممكن تنحذف وهي مش فاضية؛ اختار فئة تنقل لها المنتجات.`
                          : 'متأكد من حذف الفئة الفاضية دي؟'}
                      </p>
                      {category.product_count > 0 && (
                        <SelectField label="انقل المنتجات إلى" value={moveTarget} onChange={setMoveTarget}>
                          <option value="">— اختار فئة —</option>
                          {rows
                            .filter((row) => row.id !== category.id)
                            .map((row) => (
                              <option key={row.id} value={row.id}>
                                {row.name_ar}
                              </option>
                            ))}
                        </SelectField>
                      )}
                      <div className="flex flex-wrap gap-2">
                        <GhostButton
                          tone="danger"
                          disabled={remove.isPending || (category.product_count > 0 && !moveTarget)}
                          onClick={() => remove.mutate({ category, moveTo: moveTarget || null })}
                        >
                          {category.product_count > 0 ? 'انقل واحذف' : 'احذف'}
                        </GhostButton>
                        <GhostButton
                          onClick={() => {
                            setPendingDelete(null)
                            setMoveTarget('')
                          }}
                        >
                          إلغاء
                        </GhostButton>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        {formOpen && (
          <Modal title={editingId ? 'تعديل الفئة' : 'فئة جديدة'} onClose={() => setFormOpen(false)}>
        <form
          noValidate
          onSubmit={form.handleSubmit((data) => save.mutate(data))}
          aria-label={editingId ? 'تعديل فئة' : 'إضافة فئة'}
          className="space-y-4"
        >
          <h2 className="text-[10px] font-semibold uppercase tracking-[0.18em] text-coal/45">
            {editingId ? 'تعديل الفئة' : 'إضافة فئة'}
          </h2>

          <TextField
            label="اسم الفئة (عربي)"
            value={values.name_ar ?? ''}
            onChange={(value) => {
              setValue('name_ar', value)
              if (!editingId && !slugTouched) {
                const suggestion = slugify(value)
                if (suggestion) setValue('slug', suggestion)
              }
            }}
            error={errors.name_ar?.message}
          />

          <TextField
            label="الرابط المختصر (slug)"
            value={values.slug ?? ''}
            onChange={(value) => {
              setSlugTouched(true)
              setValue('slug', value.trim().toLowerCase())
            }}
            error={errors.slug?.message}
            hint="حروف إنجليزية صغيرة وأرقام وشرطات — بيتولّد من الاسم."
            ltr
          />

          <NumberField
            label="الترتيب (sort)"
            value={values.sort ?? 0}
            onChange={(value) => setValue('sort', value)}
            error={errors.sort?.message}
            min={0}
          />

          <SwitchField
            label="نشطة"
            hint="تظهر في المتجر"
            checked={values.active ?? true}
            onChange={(checked) => setValue('active', checked)}
          />

          <div className="flex flex-wrap gap-2">
            <GhostButton tone="primary" type="submit" disabled={save.isPending || categoriesQuery.isPending}>
              {save.isPending ? 'بيحفظ…' : editingId ? 'حفظ التعديلات' : 'إضافة'}
            </GhostButton>
            {editingId && (
              <GhostButton type="button" onClick={() => fill(null)}>
                فئة جديدة
              </GhostButton>
            )}
          </div>
        </form>
          </Modal>
        )}
      </div>
    </div>
  )
}
