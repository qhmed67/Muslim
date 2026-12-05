const GARMENT_COLORS: Record<string, string> = {
  sand: '#D9C9A8',
  olive: '#5B6341',
  black: '#1A1A1A',
  rust: '#A0522D',
  'off-white': '#F4F0E8',
  orange: '#FB5B03',
}

export function HoodieGlyph({ color, className }: { color?: string; className?: string }) {
  const fill = GARMENT_COLORS[color ?? 'black'] ?? '#1A1A1A'
  return (
    <svg viewBox="0 0 240 260" className={className} role="img" aria-label="رسم توضيحي لهودي">
      <path d="M83 54c4-21 18-34 37-34s33 13 37 34l33 17 29 53-30 18-14-24v117H65V118l-14 24-30-18 29-53 33-17Z" fill={fill} />
      <path d="M83 54c7 25 20 38 37 38s30-13 37-38c-7-21-20-34-37-34S90 33 83 54Z" fill="none" stroke="#1A1A1A" strokeWidth="5" />
      <path d="M120 92v159M106 91l4 40m24-40-4 40" fill="none" stroke="#1A1A1A" strokeWidth="4" strokeLinecap="round" opacity=".55" />
      <path d="M80 174h80v48H80z" fill="none" stroke="#1A1A1A" strokeWidth="4" opacity=".4" />
    </svg>
  )
}
