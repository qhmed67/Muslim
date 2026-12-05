// Garment colors in the local MUSLIM placeholder catalog.
export const COLORS: Record<string, { hex: string; label: string }> = {
  sand: { hex: '#D9C9A8', label: 'رملي' },
  olive: { hex: '#5B6341', label: 'زيتي' },
  black: { hex: '#1A1A1A', label: 'أسود' },
  rust: { hex: '#A0522D', label: 'صدئي' },
  'off-white': { hex: '#F4F0E8', label: 'أوف وايت' },
  orange: { hex: '#FB5B03', label: 'برتقالي' },
}

export function colorHex(key: string): string {
  return COLORS[key]?.hex ?? '#ccc'
}

export function colorLabel(key: string): string {
  return COLORS[key]?.label ?? key
}
