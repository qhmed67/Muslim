/**
 * Drive file-id / image-URL helpers. Pure string maths, no SDK: the storefront
 * renders these URLs too, so they must not drag the admin Drive client into
 * the public bundle.
 */

/**
 * Direct-renderable <img src> for a public Drive file. The thumbnail host is
 * the only Google-served form that reliably returns image bytes: the legacy
 * `uc?export=view&id=<id>` host now answers with an HTML interstitial/redirect
 * for owner-uploaded files, which renders as a blank <img>.
 */
export function driveImageUrl(id: string): string {
  return `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w1600`
}

/**
 * Extract the Drive file id from any URL shape this app has ever stored:
 * `uc?export=view&id=<id>` (legacy), `thumbnail?id=<id>` (current), or
 * `file/d/<id>/…` (manual paste). Returns null for non-Drive URLs.
 */
export function driveFileId(url: string | null | undefined): string | null {
  if (!url) return null
  if (!/\bdrive\.google\.com\b/i.test(url)) return null
  try {
    const parsed = new URL(url)
    const idParam = parsed.searchParams.get('id')
    if (idParam) return idParam
    const pathMatch = parsed.pathname.match(/\/d\/([\w-]{10,})/)
    if (pathMatch) return pathMatch[1]
  } catch {
    // Not a parseable URL — fall back to a loose id scan on the raw string.
    const loose = url.match(/[?&]id=([\w-]{10,})/) ?? url.match(/\/d\/([\w-]{10,})/)
    if (loose) return loose[1]
  }
  return null
}

/**
 * Rewrite any stored Drive URL (old `uc?export=view` host, new thumbnail host,
 * or `file/d/<id>` paste) into the reliable thumbnail form. Non-Drive URLs are
 * returned unchanged. Use this wherever a products.images URL is rendered.
 */
export function toDriveImageUrl(url: string | null | undefined): string | null {
  const id = driveFileId(url)
  return id ? driveImageUrl(id) : (url ?? null)
}
