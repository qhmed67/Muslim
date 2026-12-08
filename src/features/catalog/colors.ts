// Garment colours. These six are the fallback the storefront starts from; the admin can
// add more from /admin, and the storefront reads the same product_colors table.
export type ColorChoice = { key: string; label: string; hex: string }

export const COLORS: Record<string, { hex: string; label: string }> = {
  sand: { hex: '#D9C9A8', label: 'رملي' },
  olive: { hex: '#5B6341', label: 'زيتي' },
  black: { hex: '#1A1A1A', label: 'أسود' },
  rust: { hex: '#A0522D', label: 'صدئي' },
  'off-white': { hex: '#F4F0E8', label: 'أوف وايت' },
  orange: { hex: '#FB5B03', label: 'برتقالي' },
}

// What the storefront draws until the colour list arrives (or if it fails to load),
// so a swatch never renders as a blank circle.
export const FALLBACK_COLORS: ColorChoice[] = Object.entries(COLORS).map(([key, value]) => ({
  key,
  label: value.label,
  hex: value.hex,
}))

const EXTRA = new Map<string, ColorChoice>()

/** Remember colours the database knows about, so labels resolve without a query. */
export function registerColors(colors: readonly ColorChoice[]) {
  EXTRA.clear()
  for (const color of colors) EXTRA.set(color.key, color)
}

export function colorHex(key: string): string {
  return EXTRA.get(key)?.hex ?? COLORS[key]?.hex ?? '#ccc'
}

export function colorLabel(key: string): string {
  return EXTRA.get(key)?.label ?? COLORS[key]?.label ?? key
}

/** 'Olive Green' -> 'olive-green'. Arabic names have no ASCII slug, so callers pass one. */
export function slugifyColor(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
}

/** #a0522d or #a0522dff (from the picker) -> #A0522D. */
export function normalizeHex(value: string): string | null {
  const hex = value.trim().replace(/^#/, '').slice(0, 6)
  return /^[0-9a-fA-F]{6}$/.test(hex) ? `#${hex.toUpperCase()}` : null
}

/** The nearest seeded colour to an arbitrary hex, so the list is never empty. */
export function closestColor(hex: string): ColorChoice {
  const target = hexToRgb(hex)
  if (!target) return FALLBACK_COLORS[0]
  let best = FALLBACK_COLORS[0]
  let bestDistance = Number.POSITIVE_INFINITY
  for (const color of FALLBACK_COLORS) {
    const rgb = hexToRgb(color.hex)
    if (!rgb) continue
    const distance = (rgb.r - target.r) ** 2 + (rgb.g - target.g) ** 2 + (rgb.b - target.b) ** 2
    if (distance < bestDistance) {
      bestDistance = distance
      best = color
    }
  }
  return best
}

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const value = normalizeHex(hex)
  if (!value) return null
  return {
    r: parseInt(value.slice(1, 3), 16),
    g: parseInt(value.slice(3, 5), 16),
    b: parseInt(value.slice(5, 7), 16),
  }
}

/** Readable ink for a swatch: light colours get dark text, dark colours get light text. */
export function contrastInk(hex: string): string {
  const rgb = hexToRgb(hex)
  if (!rgb) return '#1A1A1A'
  const luminance = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255
  return luminance > 0.6 ? '#1A1A1A' : '#FFFFFF'
}
