/**
 * Google Drive client for admin product photos.
 *
 * IMPORTANT (why no service account): a Google Cloud service account has 0 bytes
 * of Drive quota — uploads through it always fail. Every upload here instead uses
 * an OAuth access token for the ADMIN'S OWN Google account, obtained in the
 * browser via Google Identity Services with the narrow scope
 * `https://www.googleapis.com/auth/drive.file` (the app may only see files it
 * created itself). The token lives ~1 hour in memory only; never persisted,
 * never logged. No client secret exists anywhere in this bundle — an OAuth
 * client id for a Web application is public by definition (VITE_GOOGLE_CLIENT_ID).
 *
 * Loading of https://accounts.google.com/gsi/client is lazy: nothing Drive-related
 * is fetched until the admin actually uploads a photo.
 */

const OAUTH_SCOPE = 'https://www.googleapis.com/auth/drive.file'
const MAX_IMAGE_BYTES = 10 * 1024 * 1024 // 10 MB — owner's photos are ~2 MB, 15 GB budget ≈ 7500 photos
const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const

export function driveClientId(): string | null {
  const value = import.meta.env.VITE_GOOGLE_CLIENT_ID
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

export type DriveErrorCode =
  | 'auth' // 401 / missing consent — the UI must call beginDriveAuth() again
  | 'quota' // 403 storageQuotaExceeded — the admin's Google account is out of space
  | 'config' // VITE_GOOGLE_CLIENT_ID missing — owner setup TODO, not a runtime bug
  | 'invalid_file' // client-side validation failed
  | 'network' // fetch/XHR level failure (offline, CORS, blocked extension)
  | 'api' // any other Drive API error

export class DriveError extends Error {
  code: DriveErrorCode
  constructor(code: DriveErrorCode, message: string) {
    super(message)
    this.code = code
    this.name = 'DriveError'
  }
}

/* ------------------------------------------------------------------ */
/* Token handling (Google OAuth, same tab)                             */
/* ------------------------------------------------------------------ */

const AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth'
const STATE_KEY = 'muslim:drive:oauth-state'

let cachedToken: string | null = null
let tokenExpiresAt = 0

/** Token still valid (with a 60 s safety margin)? */
export function hasDriveToken(): boolean {
  return Boolean(cachedToken) && Date.now() < tokenExpiresAt
}

export function getDriveToken(): string | null {
  return hasDriveToken() ? cachedToken : null
}

/** Drop a dead/expired token so the next call re-prompts instead of looping on 401. */
function invalidateToken(): void {
  cachedToken = null
  tokenExpiresAt = 0
}

/**
 * Send the browser to Google in this same tab. It comes back to this exact page
 * with `#access_token=...`; consumeDriveRedirect() picks it up on mount.
 *
 * The redirect URI must be registered in Google Cloud Console for every origin
 * the admin uses (production and localhost).
 */
export function beginDriveAuth(): void {
  const clientId = driveClientId()
  if (!clientId) {
    throw new DriveError(
      'config',
      'TODO(owner): إعداد مطلوب — أنشئ OAuth Client ID من Google Cloud Console (Web application، Authorized origin: https://muslim-store.vercel.app) وحُطه في VITE_GOOGLE_CLIENT_ID.',
    )
  }

  const state = crypto.randomUUID()
  try {
    sessionStorage.setItem(STATE_KEY, state)
  } catch {
    // Storage can be disabled; the state check is then skipped on return.
  }

  const url = new URL(AUTHORIZE_URL)
  url.searchParams.set('client_id', clientId)
  url.searchParams.set('redirect_uri', window.location.origin + window.location.pathname)
  url.searchParams.set('response_type', 'token')
  url.searchParams.set('scope', OAUTH_SCOPE)
  url.searchParams.set('include_granted_scopes', 'true')
  url.searchParams.set('prompt', 'select_account consent')
  url.searchParams.set('state', state)
  window.location.assign(url.toString())
}

export type DriveRedirectResult = { kind: 'token' } | { kind: 'error'; message: string } | null

/**
 * Reads the OAuth result from the URL fragment after Google sends the admin
 * back, and removes it immediately: an access token must not stay in the
 * address bar or in browser history.
 */
export function consumeDriveRedirect(): DriveRedirectResult {
  const raw = window.location.hash.replace(/^#/, '')
  if (!raw) return null
  const params = new URLSearchParams(raw)
  const token = params.get('access_token')
  const error = params.get('error')
  if (!token && !error) return null

  window.history.replaceState(null, '', window.location.pathname + window.location.search)

  let expected: string | null = null
  try {
    expected = sessionStorage.getItem(STATE_KEY)
    sessionStorage.removeItem(STATE_KEY)
  } catch {
    // Storage can be disabled; fall through without the state check.
  }
  if (expected && params.get('state') !== expected) {
    return { kind: 'error', message: 'رد جوجل مش من الطلب بتاعنا. جرّب تاني.' }
  }
  if (error || !token) return { kind: 'error', message: 'الدخول بجوجل اتلغى. جرّب تاني.' }

  const expiresIn = Number(params.get('expires_in') ?? 3600)
  cachedToken = token
  tokenExpiresAt = Date.now() + Math.max(60, (Number.isFinite(expiresIn) ? expiresIn : 3600) - 60) * 1000
  return { kind: 'token' }
}

/* ------------------------------------------------------------------ */
/* Validation                                                          */
/* ------------------------------------------------------------------ */

/**
 * Returns an Arabic error message for a rejected file, or null when the file
 * is an accepted image (jpeg / png / webp) up to 10 MB.
 */
export function validateImageFile(file: File): string | null {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type as (typeof ACCEPTED_IMAGE_TYPES)[number])) {
    return 'الصورة لازم تكون JPG أو PNG أو WEBP.'
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return 'الصورة أكبر من 10 ميجا. صغّرها وجرّب تاني.'
  }
  return null
}

/* ------------------------------------------------------------------ */
/* Upload                                                              */
/* ------------------------------------------------------------------ */

// URL maths lives in lib so the storefront can render Drive images without
// pulling this SDK-bearing module into the public bundle.
import { driveImageUrl } from '../../lib/driveUrl'

export { driveFileId, driveImageUrl, toDriveImageUrl } from '../../lib/driveUrl'
export type DriveUploadResult = {
  id: string
  /** Direct-renderable URL for <img src> — `https://drive.google.com/thumbnail?id=<id>&sz=w1600`
   *  (see driveImageUrl). The old `uc?export=view&id=<id>` host serves an HTML
   *  interstitial for owner uploads, so it is no longer used or accepted. */
  url: string
  name: string
  size: number
  mimeType: string
}

export type DriveUploadOptions = {
  /** Create (or reuse) a Drive folder with this name as the parent. */
  folderName?: string
  /** Nested folders to create/reuse in order, e.g. [MUSLIM, category, product]. */
  folderPath?: string[]
  /** Desired file name (extension added from the MIME type when missing). */
  fileName?: string
  /** 0 → 1, for progress bars on the upload itself. */
  onProgress?: (fraction: number) => void
}

function apiErrorMessage(status: number, body: unknown): DriveError {
  const reason =
    typeof body === 'object' && body !== null
      ? String(
          (body as { error?: { errors?: Array<{ reason?: string }>; message?: string } }).error
            ?.errors?.[0]?.reason ??
            (body as { error?: { message?: string } }).error?.message ??
            '',
        )
      : ''

  if (status === 401 || status === 404) {
    return new DriveError('auth', 'صلاحية جوجل خلصت. اضغط "اختيار صورة" تاني من فضلك.')
  }
  if (status === 403 && reason.includes('storageQuotaExceeded')) {
    return new DriveError(
      'quota',
      'حساب جوجل كمل مساحته (15 جيجا). امسح ملفات قديمة من Drive أو استخدم حساب تاني فيه مساحة.',
    )
  }
  if (status === 403) {
    return new DriveError(
      'api',
      'جوجل رفض العملية (403). تأكد إن Drive API مفعّلة في المشروع وإن الصلاحية اتحبست مش من الحصة (quota).',
    )
  }
  return new DriveError('api', `جوجل رجّع خطأ (${status}). جرّب تاني بعد شوية.`)
}

async function driveFetch(url: string, init: RequestInit): Promise<Response> {
  let response: Response
  try {
    response = await fetch(url, init)
  } catch {
    throw new DriveError(
      'network',
      'مش قادر أوصل لجوجل. اتأكد من الاتصال بالإنترنت وإن مفيش إضافة بتحجب googleapis.com.',
    )
  }
  if (!response.ok) {
    if (response.status === 401) invalidateToken()
    let body: unknown = null
    try {
      body = await response.json()
    } catch {
      body = null
    }
    throw apiErrorMessage(response.status, body)
  }
  return response
}

async function authorizedHeaders(): Promise<HeadersInit> {
  const token = getDriveToken()
  if (!token) throw new DriveError('auth', 'سجّل دخول جوجل الأول عشان ترفع الصورة.')
  return { Authorization: `Bearer ${token}` }
}

/** Folder ids by parent+name for this session; uploads reuse the same tree. */
const folderCache = new Map<string, string>()

// Drive names cannot contain / or a backslash, and control characters only
// break queries. Admin-typed product/category/colour names are sanitized
// once here so every folder and file lookup uses the same safe form.
function sanitizeDriveName(name: string): string {
  const cleaned = name
    // eslint-disable-next-line no-control-regex
    .replace(/[/\\\u0000-\u001f]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
  return cleaned || 'بدون اسم'
}

function escapeQueryValue(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll("'", "\\'")
}

async function findFolder(
  rawName: string,
  parentId: string | null,
  create: boolean,
): Promise<string | null> {
  const name = sanitizeDriveName(rawName)
  const cacheKey = `${parentId ?? 'root'}/${name}`
  const cached = folderCache.get(cacheKey)
  if (cached) return cached

  const parentClause = parentId ? `'${parentId}' in parents` : "'root' in parents"
  const query = [
    `name = '${escapeQueryValue(name)}'`,
    "mimeType = 'application/vnd.google-apps.folder'",
    'trashed = false',
    parentClause,
  ].join(' and ')
  const searchUrl = `https://www.googleapis.com/drive/v3/files?spaces=drive&fields=files(id)&orderBy=createdTime asc&pageSize=1&q=${encodeURIComponent(query)}`

  const found = await driveFetch(searchUrl, { headers: await authorizedHeaders() })
  const foundBody = (await found.json()) as { files?: Array<{ id?: string }> }
  const existing = foundBody.files?.[0]?.id
  if (existing) {
    folderCache.set(cacheKey, existing)
    return existing
  }
  if (!create) return null

  const created = await driveFetch('https://www.googleapis.com/drive/v3/files', {
    method: 'POST',
    headers: { ...(await authorizedHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name,
      mimeType: 'application/vnd.google-apps.folder',
      ...(parentId ? { parents: [parentId] } : {}),
    }),
  })
  const createdBody = (await created.json()) as { id?: string }
  if (!createdBody.id) throw new DriveError('api', 'تعذّر إنشاء مجلد الصور في Drive.')
  folderCache.set(cacheKey, createdBody.id)
  return createdBody.id
}

/** Find a Drive folder by name (files the app created) or create it. */
async function findOrCreateFolder(name: string): Promise<string> {
  const id = await findFolder(name, null, true)
  if (!id) throw new DriveError('api', 'تعذّر إنشاء مجلد الصور في Drive.')
  return id
}

async function findFolderPath(path: string[], create: boolean): Promise<string | null> {
  let parentId: string | null = null
  for (const name of path) {
    if (!name.trim()) continue
    parentId = await findFolder(name.trim(), parentId, create)
    if (!parentId) return null
  }
  return parentId
}

async function findOrCreateFolderPath(path: string[]): Promise<string> {
  const id = await findFolderPath(path, true)
  if (!id) throw new DriveError('api', 'تعذّر إنشاء مجلد الصور في Drive.')
  return id
}

/** Locate an existing folder path without creating anything (for cleanup). */
export async function findDriveFolderPath(path: string[]): Promise<string | null> {
  return findFolderPath(path, false)
}

const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

function withExtension(name: string, mimeType: string): string {
  if (/\.(jpe?g|png|webp)$/i.test(name)) return name
  const extension = EXT_BY_MIME[mimeType]
  return extension ? `${name}.${extension}` : name
}

/** Drive allows duplicate names; suffix instead so each upload stays findable. */
async function uniqueDriveFileName(name: string, parentId: string | null): Promise<string> {
  if (!parentId) return name
  const dot = name.lastIndexOf('.')
  const base = dot > 0 ? name.slice(0, dot) : name
  const extension = dot > 0 ? name.slice(dot) : ''
  let candidate = name
  for (let attempt = 2; attempt <= 50; attempt += 1) {
    const query = [
      `name = '${escapeQueryValue(candidate)}'`,
      `'${parentId}' in parents`,
      'trashed = false',
    ].join(' and ')
    const searchUrl = `https://www.googleapis.com/drive/v3/files?spaces=drive&fields=files(id)&pageSize=1&q=${encodeURIComponent(query)}`
    const found = await driveFetch(searchUrl, { headers: await authorizedHeaders() })
    const foundBody = (await found.json()) as { files?: Array<{ id?: string }> }
    if (!foundBody.files?.length) return candidate
    candidate = `${base} ${attempt}${extension}`
  }
  return candidate
}

/**
 * Multipart upload of one image to the admin's own Drive, then make it
 * public-read (anyone with the link) so the storefront can render it with
 * `<img src>`. Resolves with the direct-renderable URL.
 */
async function uploadOnce(
  file: File,
  opts?: DriveUploadOptions,
): Promise<DriveUploadResult> {
  const invalid = validateImageFile(file)
  if (invalid) throw new DriveError('invalid_file', invalid)

  if (!driveClientId()) {
    throw new DriveError(
      'config',
      'TODO(owner): إعداد مطلوب — VITE_GOOGLE_CLIENT_ID مش موجود. أنشئ OAuth Client ID (Web application) من Google Cloud Console → APIs & Services → Credentials، وAuthorized origin: https://muslim-store.vercel.app.',
    )
  }

  const token = getDriveToken()
  if (!token) throw new DriveError('auth', 'سجّل دخول جوجل الأول عشان ترفع الصورة.')

  let parentId: string | null = null
  if (opts?.folderPath?.length) {
    parentId = (await findOrCreateFolderPath(opts.folderPath)) || null
  } else if (opts?.folderName) {
    parentId = await findOrCreateFolder(opts.folderName)
  }

  const desiredName = opts?.fileName
    ? withExtension(sanitizeDriveName(opts.fileName), file.type)
    : file.name
  const finalName = opts?.fileName ? await uniqueDriveFileName(desiredName, parentId) : desiredName
  const metadata: Record<string, unknown> = { name: finalName, mimeType: file.type }
  if (parentId) metadata.parents = [parentId]

  // XHR (not fetch) so the caller gets real upload progress events.
  const uploaded = await new Promise<{ id: string; name: string; mimeType: string; size: number }>(
    (resolve, reject) => {
      const boundary = `muslim-drive-${Math.random().toString(36).slice(2)}`
      const url =
        'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=' +
        encodeURIComponent('id,name,mimeType,size')

      const xhr = new XMLHttpRequest()
      xhr.open('POST', url)
      xhr.setRequestHeader('Authorization', `Bearer ${token}`)
      xhr.setRequestHeader('Content-Type', `multipart/related; boundary=${boundary}`)
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) opts?.onProgress?.(event.loaded / event.total)
      }
      xhr.onerror = () =>
        reject(
          new DriveError(
            'network',
            'الاتصال بجوجل انقطع وقت الرفع. تأكد من الإنترنت وجرّب تاني.',
          ),
        )
      xhr.onload = () => {
        if (xhr.status === 401) invalidateToken()
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            resolve(JSON.parse(xhr.responseText))
          } catch {
            reject(new DriveError('api', 'رد غير متوقع من جوجل بعد الرفع.'))
          }
        } else {
          try {
            reject(apiErrorMessage(xhr.status, JSON.parse(xhr.responseText)))
          } catch {
            reject(apiErrorMessage(xhr.status, null))
          }
        }
      }

      // multipart/related needs each part to carry its own headers and a blank
      // line before the body. The file part was missing both, so Drive read the
      // image bytes as part of the JSON part and rejected the request with 400.
      const before =
        `--${boundary}\r\n` +
        'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
        `${JSON.stringify(metadata)}\r\n` +
        `--${boundary}\r\n` +
        `Content-Type: ${file.type}\r\n\r\n`
      const after = `\r\n--${boundary}--\r\n`
      xhr.send(new Blob([before, file, after], { type: 'multipart/related; boundary=' + boundary }))
    },
  )

  // Anyone-with-link reader — required for the public <img> URL below.
  await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${uploaded.id}/permissions?fields=id`,
    {
      method: 'POST',
      headers: { ...(await authorizedHeaders()), 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'reader', type: 'anyone' }),
    },
  ).catch((error: unknown) => {
    // The file itself uploaded fine; a failed share is recoverable, so surface
    // it but don't lose the file id.
    if (error instanceof DriveError) throw error
    throw new DriveError('api', 'اترفعت الصورة بس تعذّر تفعيل المشاركة. جرّب تاني.')
  })

  return {
    id: uploaded.id,
    url: driveImageUrl(uploaded.id),
    name: uploaded.name,
    size: Number(uploaded.size ?? file.size),
    mimeType: uploaded.mimeType || file.type,
  }
}

/**
 * Upload with one automatic retry: GIS tokens live only ~1 hour, so a token
 * that was fine when the admin opened the form can expire mid-flow. On 401
 * (mapped to code 'auth') we re-prompt once and try the whole upload again.
 */
export async function uploadToDrive(
  file: File,
  opts?: DriveUploadOptions,
): Promise<DriveUploadResult> {
  try {
    return await uploadOnce(file, opts)
  } catch (error) {
    if (error instanceof DriveError && error.code === 'auth') {
      invalidateToken()
      throw new DriveError('auth', 'صلاحية جوجل خلصت. اختار الصورة تاني عشان تسجل الدخول من جديد.')
    }
    throw error
  }
}

/** Permanently delete a file this app created (drive.file scope allows it). */
export async function deleteFromDrive(fileId: string): Promise<void> {
  await driveFetch(`https://www.googleapis.com/drive/v3/files/${fileId}`, {
    method: 'DELETE',
    headers: await authorizedHeaders(),
  })
}

/**
 * Move an app-created file or folder to trash (recoverable for 30 days).
 * Best-effort by design: returns false when signed out or Drive refuses, so
 * callers never redirect or fail a database delete over cleanup.
 */
export async function trashDriveFile(fileId: string | null | undefined): Promise<boolean> {
  if (!fileId || !getDriveToken()) return false
  try {
    const response = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}`, {
      method: 'PATCH',
      headers: { ...(await authorizedHeaders()), 'Content-Type': 'application/json' },
      body: JSON.stringify({ trashed: true }),
    })
    if (response.status === 401) invalidateToken()
    return response.ok
  } catch {
    return false
  }
}

/** Trash a folder only when nothing untrashed is left inside it. */
export async function trashDriveFolderIfEmpty(folderId: string | null | undefined): Promise<boolean> {
  if (!folderId || !getDriveToken()) return false
  try {
    const query = `'${folderId}' in parents and trashed = false`
    const searchUrl = `https://www.googleapis.com/drive/v3/files?spaces=drive&fields=files(id)&pageSize=1&q=${encodeURIComponent(query)}`
    const found = await driveFetch(searchUrl, { headers: await authorizedHeaders() })
    const foundBody = (await found.json()) as { files?: Array<{ id?: string }> }
    if (foundBody.files?.length) return false
  } catch {
    return false
  }
  return trashDriveFile(folderId)
}
