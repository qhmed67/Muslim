import { useEffect, useId, useRef, useState } from 'react'
import type { ChangeEvent, ReactNode } from 'react'
import { colorLabel, normalizeHex } from '../catalog/colors'
import { STOCK_STATUS_LABEL } from '../catalog/colorsApi'
import type { StockStatus } from '../catalog/types'

/**
 * Small shared UI atoms for the admin catalog screens, matching the visual language
 * of the existing orders screen: bone background, sand hairlines, square corners,
 * uppercase micro-labels, 40px touch targets. All Arabic + RTL — logical properties
 * only (`ps-`/`pe-`, `text-start`, `ms-auto`).
 */

/**
 * Chips of free text (sizes, handle types, extra colors). Enter or "add" pushes the
 * value; a chip removal is a normal button so the change stays a plain state update.
 */

export const ADMIN_INPUT_CLASS =
  'h-10 w-full rounded-none border border-sand bg-white px-3 text-sm outline-none transition-colors focus:border-coal aria-[invalid=true]:border-rose-300'

export function FieldShell({
  id,
  label,
  hint,
  error,
  ltr = false,
  children,
}: {
  id?: string
  label: string
  hint?: string
  error?: string
  ltr?: boolean
  children: ReactNode
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[11px] font-semibold" dir={ltr ? 'ltr' : undefined}>
        {label}
      </label>
      {children}
      {error ? (
        <p role="alert" className="mt-1 text-[11px] text-rose-700">
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1 text-[11px] text-coal/50">{hint}</p>
      ) : null}
    </div>
  )
}

export function TextField({
  label,
  value,
  onChange,
  error,
  hint,
  type = 'text',
  ltr = false,
 placeholder,
  inputMode,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  hint?: string
  type?: string
  ltr?: boolean
  placeholder?: string
  inputMode?: 'text' | 'numeric' | 'decimal'
}) {
  const id = useId()
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} ltr={ltr}>
      <input
        id={id}
        type={type}
        inputMode={inputMode}
        placeholder={placeholder}
        value={value}
        dir={ltr ? 'ltr' : 'auto'}
        aria-invalid={error ? true : undefined}
        onChange={(event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value)}
        className={ADMIN_INPUT_CLASS}
      />
    </FieldShell>
  )
}

export function NumberField({
  label,
  value,
  onChange,
  error,
  hint,
  min,
  max,
  step,
}: {
  label: string
  value: number
  onChange: (value: number) => void
  error?: string
  hint?: string
  min?: number
  max?: number
  step?: number
}) {
  const id = useId()
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} ltr>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        dir="ltr"
        value={Number.isFinite(value) ? String(value) : ''}
        min={min}
        max={max}
        step={step}
        aria-invalid={error ? true : undefined}
        onChange={(event) => onChange(event.target.value === '' ? 0 : Number(event.target.value))}
        className={ADMIN_INPUT_CLASS}
      />
    </FieldShell>
  )
}

export function TextAreaField({
  label,
  value,
  onChange,
  error,
  hint,
  rows = 4,
  placeholder,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  hint?: string
  rows?: number
  placeholder?: string
}) {
  const id = useId()
  return (
    <FieldShell id={id} label={label} hint={hint} error={error}>
      <textarea
        id={id}
        rows={rows}
        placeholder={placeholder}
        value={value}
        aria-invalid={error ? true : undefined}
        onChange={(event: ChangeEvent<HTMLTextAreaElement>) => onChange(event.target.value)}
        className="w-full rounded-none border border-sand bg-white px-3 py-2 text-sm leading-6 outline-none transition-colors focus:border-coal aria-[invalid=true]:border-rose-300 resize-y min-h-24"
      />
    </FieldShell>
  )
}

export function SelectField({
  label,
  value,
  onChange,
  error,
  hint,
  children,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  hint?: string
  children: ReactNode
}) {
  const id = useId()
  return (
    <FieldShell id={id} label={label} hint={hint} error={error}>
      <select
        id={id}
        value={value}
        aria-invalid={error ? true : undefined}
        onChange={(event: ChangeEvent<HTMLSelectElement>) => onChange(event.target.value)}
        className={`${ADMIN_INPUT_CLASS} pe-2`}
      >
        {children}
      </select>
    </FieldShell>
  )
}

export function SwitchField({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
  hint?: string
}) {
  const id = useId()
  return (
    <div className="flex items-center justify-between gap-3 border border-sand bg-white px-3 py-2">
      <label htmlFor={id} className="text-[11px] font-semibold">
        {label}
        {hint && <span className="mt-0.5 block text-[10px] font-normal text-coal/50">{hint}</span>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        // Off is red and on is green, for every switch in the admin. Those are the
        // only two colours a switch may use, so it never borrows a tinted grey and
        // reads as "not on" at a glance.
        className={`relative h-8 w-14 shrink-0 border transition-colors ${
          checked ? 'border-green-600 bg-green-600' : 'border-red-600 bg-red-600'
        }`}
      >
        <span
          aria-hidden
          className="absolute top-1 block h-6 w-6 bg-bone transition-[inset-inline-start] duration-200"
          style={{ insetInlineStart: checked ? 'calc(100% - 1.75rem)' : '0.25rem' }}
        />
        <span className="sr-only">{checked ? 'مفعّل' : 'متوقف'}</span>
      </button>
    </div>
  )
}

export function TagInput({
  label,
  values,
  onChange,
  error,
  hint,
  placeholder,
  suggestions,
  maxLength = 40,
  labelFor,
}: {
  label: string
  values: string[]
  onChange: (values: string[]) => void
  error?: string
  hint?: string
  placeholder?: string
  suggestions?: string[]
  maxLength?: number
  /** Human label for a stored value (e.g. a colour key -> its Arabic name). */
  labelFor?: (value: string) => string
}) {
  const id = useId()
  const [draft, setDraft] = useState('')

  function add() {
    const value = draft.trim().slice(0, maxLength)
    if (!value) return
    if (values.some((item) => item.toLowerCase() === value.toLowerCase())) {
      setDraft('')
      return
    }
    onChange([...values, value])
    setDraft('')
  }

  return (
    <FieldShell id={id} label={label} hint={hint} error={error}>
      <div className="flex gap-2">
        <input
          id={id}
          value={draft}
          placeholder={placeholder}
          list={suggestions && suggestions.length > 0 ? `${id}-list` : undefined}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              add()
            }
          }}
          className={ADMIN_INPUT_CLASS}
        />
        <button
          type="button"
          onClick={add}
          disabled={!draft.trim()}
          className="h-10 shrink-0 border border-coal/20 px-3 text-xs font-semibold transition-colors hover:border-coal disabled:opacity-40"
        >
          إضافة
        </button>
      </div>
      {suggestions && suggestions.length > 0 && (
        <datalist id={`${id}-list`}>
          {suggestions.map((item) => (
            <option key={item} value={item} />
          ))}
        </datalist>
      )}
      {values.length > 0 ? (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {values.map((item, index) => (
            <li key={`${item}-${index}`}>
              <button
                type="button"
                onClick={() => onChange(values.filter((_, position) => position !== index))}
                disabled={values.length === 1}
                aria-label={`حذف ${labelFor ? labelFor(item) : item}`}
                className="inline-flex items-center gap-1.5 border border-sand bg-bone px-2 py-1 text-[11px] font-semibold transition-colors hover:border-rose-300 hover:text-rose-700 disabled:opacity-40"
              >
                {labelFor ? labelFor(item) : item}
                <span aria-hidden className="text-coal/40">
                  ×
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-[11px] text-coal/45">افضل اختيار واحد على الأقل.</p>
      )}
    </FieldShell>
  )
}

/**
 * Admin dialog. Bottom sheet on phones, centered card from sm up, so a form
 * opened from a button at the top of a long list is always visible.
 */
export function Modal({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: ReactNode
}) {
  const panel = useRef<HTMLDivElement>(null)

  // Mount only: lock the page and focus the dialog. Re-running this on every
  // render used to steal focus from the field being typed in.
  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panel.current?.focus()
    return () => {
      document.body.style.overflow = previous
    }
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      className="admin-modal-backdrop fixed inset-0 z-50 flex items-end justify-center bg-coal/55 sm:items-center sm:p-6"
      onClick={onClose}
      role="presentation"
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        className="admin-modal max-h-[92dvh] w-full max-w-2xl overflow-y-auto border border-sand bg-white shadow-2xl outline-none sm:max-h-[85vh]"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-sand bg-white/95 px-4 py-3 backdrop-blur">
          <h2 className="text-sm font-bold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="grid h-9 w-9 place-items-center border border-sand text-lg leading-none transition-[border-color,background-color,transform] duration-150 hover:border-coal active:scale-95"
          >
            ×
          </button>
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>
  )
}

export function Panel({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="border border-sand bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sand px-4 py-3">
        <h2 className="text-[10px] font-semibold uppercase tracking-[0.18em] text-coal/45">{title}</h2>
        {actions}
      </div>
      <div className="p-4">{children}</div>
    </section>
  )
}

export function Note({ tone = 'info', children }: { tone?: 'info' | 'error' | 'warn'; children: ReactNode }) {
  const styles = {
    info: 'border-sand bg-bone/60 text-coal/70',
    error: 'border-rose-200 bg-rose-50 text-rose-800',
    warn: 'border-amber-200 bg-amber-50 text-amber-900',
  }[tone]
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={`border px-3 py-2 text-[11px] leading-5 ${styles}`}
    >
      {children}
    </p>
  )
}

export function GhostButton({
  children,
  onClick,
  disabled,
  tone = 'default',
  type = 'button',
}: {
  children: ReactNode
  onClick?: () => void
  disabled?: boolean
  tone?: 'default' | 'primary' | 'danger'
  type?: 'button' | 'submit'
}) {
  const styles = {
    default: 'border-coal/20 text-coal hover:border-coal',
    primary: 'border-coal bg-coal text-bone hover:bg-black',
    danger: 'border-rose-300 text-rose-700 hover:bg-rose-50',
  }[tone]
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex min-h-10 items-center justify-center gap-2 border px-3 py-2 text-xs font-semibold transition-[color,background-color,border-color,transform,opacity] duration-150 ease-out active:scale-[0.98] motion-reduce:transition-none disabled:opacity-40 ${styles}`}
    >
      {children}
    </button>
  )
}

export function IconButton({
  label,
  onClick,
  children,
  disabled,
}: {
  label: string
  onClick: () => void
  children: ReactNode
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="grid h-9 w-9 shrink-0 place-items-center border border-sand text-xs text-coal/60 transition-[color,border-color,transform] duration-150 hover:border-coal hover:text-coal active:scale-90 motion-reduce:transition-none disabled:opacity-30"
    >
      {children}
    </button>
  )
}

export function SectionEmpty({ children }: { children: ReactNode }) {
  return (
    <div className="border border-dashed border-sand p-8 text-center text-xs leading-6 text-coal/45">{children}</div>
  )
}
/**
 * Three-way availability for one size × colour. Three buttons rather than a select
 * because it is set dozens of times a minute, and pressing the same one again clears
 * nothing — a variant is always in one of the three states.
 */
const STOCK_ORDER: Array<{ value: StockStatus; tone: string }> = [
  { value: 'available', tone: 'border-green-600 bg-green-600 text-white' },
  { value: 'limited', tone: 'border-amber-500 bg-amber-500 text-white' },
  { value: 'out', tone: 'border-red-600 bg-red-600 text-white' },
]

export function StockStatusPicker({
  label,
  value,
  onChange,
}: {
  label: string
  value: StockStatus
  onChange: (next: StockStatus) => void
}) {
  return (
    <div role="group" aria-label={label} className="flex gap-0.5">
      {STOCK_ORDER.map((option) => {
        const active = value === option.value
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            aria-pressed={active}
            title={STOCK_STATUS_LABEL[option.value]}
            className={`min-h-8 flex-1 whitespace-nowrap border px-1 text-[10px] font-semibold transition-colors ${
              active ? option.tone : 'border-sand bg-white text-coal/50 hover:border-coal/30'
            }`}
          >
            {STOCK_STATUS_LABEL[option.value]}
          </button>
        )
      })}
    </div>
  )
}

/**
 * Palette colour picker with a swatch on the button and beside every name.
 * A native select cannot render a colour, so this is a small listbox instead.
 */
export function PaletteColorSelect({
  value,
  onChange,
  options,
  ariaLabel,
  placeholder,
}: {
  value: string
  onChange: (key: string) => void
  options: readonly { key: string; label: string; hex: string }[]
  ariaLabel: string
  placeholder?: string
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const current = options.find((option) => option.key === value)

  useEffect(() => {
    if (!open) return
    const onPointer = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={root} className="relative w-full">
      <button
        type="button"
        onClick={() => setOpen((next) => !next)}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        className="flex h-10 w-full items-center gap-2 border border-sand bg-white px-3 text-sm outline-none transition-colors hover:border-coal/40"
      >
        <span
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 rounded-full ring-1 ring-black/10 ${
            current ? '' : 'border border-dashed border-coal/40 bg-transparent'
          }`}
          style={current ? { backgroundColor: current.hex } : undefined}
        />
        <span className={`min-w-0 flex-1 truncate text-start ${current ? '' : 'text-coal/45'}`}>
          {current?.label ?? placeholder ?? ariaLabel}
        </span>
        <span aria-hidden="true">▾</span>
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label={ariaLabel}
          className="absolute inset-x-0 z-30 mt-1 grid max-h-72 grid-cols-4 gap-1 overflow-y-auto border border-sand bg-white p-1.5 shadow-lg"
        >
          {options.length === 0 && (
            <li className="col-span-4 px-2 py-2 text-[11px] text-coal/45">لا توجد ألوان بعد</li>
          )}
          {options.map((option) => {
            const selected = value === option.key
            return (
              <li key={option.key}>
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  title={option.label}
                  onClick={() => {
                    onChange(option.key)
                    setOpen(false)
                  }}
                  className={`relative flex w-full flex-col items-center gap-1 rounded-lg px-1 py-2 hover:bg-bone ${
                    selected ? 'bg-bone' : ''
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-7 w-7 shrink-0 rounded-full ${
                      selected ? 'ring-2 ring-coal ring-offset-1 ring-offset-white' : 'ring-1 ring-black/10'
                    }`}
                    style={{ backgroundColor: option.hex }}
                  />
                  <span
                    className={`w-full truncate text-center text-[10px] leading-4 ${
                      selected ? 'font-semibold' : ''
                    }`}
                  >
                    {option.label}
                  </span>
                  {selected && (
                    <span aria-hidden="true" className="absolute end-1 top-1 text-[10px] leading-none">
                      ✓
                    </span>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/**
 * A colour swatch plus an inline picker. The native <input type="color"> opens the OS
 * picker, which on Chrome and Safari includes the HSV wheel/gradient — the owner gets
 * any colour without us shipping a picker, and a hex field covers the rest.
 */
export function ColorPickerField({
  value,
  onChange,
  label = 'لون جديد',
  hint,
}: {
  value: string
  onChange: (hex: string) => void
  label?: string
  hint?: string
}) {
  const id = useId()
  const [text, setText] = useState(value)
  const normalized = normalizeHex(text) ?? value

  return (
    <FieldShell label={label} hint={hint}>
      <div className="flex flex-wrap items-center gap-2">
        <label
          htmlFor={id}
          className="relative h-10 w-10 shrink-0 cursor-pointer overflow-hidden rounded-full border border-sand"
          style={{ backgroundColor: normalized }}
          title="افتح منتقي الألوان"
        >
          <input
            id={id}
            type="color"
            value={normalized}
            onChange={(event) => {
              const hex = normalizeHex(event.target.value)
              if (!hex) return
              setText(hex)
              onChange(hex)
            }}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </label>
        <input
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            const hex = normalizeHex(event.target.value)
            if (hex) onChange(hex)
          }}
          dir="ltr"
          placeholder="#1A1A1A"
          aria-label="كود اللون"
          className="h-10 min-w-0 flex-1 border border-sand bg-white px-2 font-mono text-xs uppercase outline-none focus:border-coal/40"
        />
        <span className="w-full truncate text-[11px] text-coal/50 sm:w-auto">{colorLabel(normalized)}</span>
      </div>
    </FieldShell>
  )
}

