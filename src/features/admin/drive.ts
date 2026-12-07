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
const GSI_SRC = 'https://accounts.google.com/gsi/client'
const MAX_IMAGE_BYTES = 10 * 1024 * 1024 // 10 MB — owner's photos are ~2 MB, 15 GB budget ≈ 7500 photos
const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const

export function driveClientId(): string | null {
  const value = import.meta.env.VITE_GOOGLE_CLIENT_ID
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

export type DriveErrorCode =
  | 'auth' // 401 / missing consent — the UI must call requestDriveToken() again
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
/* Token handling (Google Identity Services)                           */
/* ------------------------------------------------------------------ */

type TokenResponse = {
  access_token?: string
  expires_in?: number
  scope?: string
  error?: string
  error_description?: string
}

type TokenClient = { requestAccessToken: (overrides?: { prompt?: string }) => void }

type GoogleGlobal = {
  accounts: {
    oauth2: {
      initTokenClient: (config: {
        client_id: string
        scope: string
        callback: (response: TokenResponse) => void
        error_callback?: (error: { type?: string; message?: string }) => void
      }) => TokenClient
    }
  }
}

declare global {
  interface Window {
    google?: GoogleGlobal
  }
}

let cachedToken: string | null = null
let tokenExpiresAt = 0
let gsiLoadPromise: Promise<void> | null = null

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

function loadGsi(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve()
  if (gsiLoadPromise) return gsiLoadPromise

  gsiLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GSI_SRC}"]`)
    const script = existing ?? document.createElement('script')
    script.src = GSI_SRC
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => {
      gsiLoadPromise = null
      reject(
        new DriveError(
          'network',
          'مش قادر أحمل خدمة تسجيل جوجل. اتأكد من الاتصال بالإنترنت ومن إن مفيش إضافة بتمنع السكربت.',
        ),
      )
    }
    if (!existing) document.head.appendChild(script)
  })
  return gsiLoadPromise
}

/**
 * Open the Google consent/picker popup and resolve with a fresh access token.
 * Call this whenever getDriveToken() returns null (first use or expiry —
 * GIS tokens live about one hour).
 */
export async function requestDriveToken(): Promise<string> {
  const clientId = driveClientId()
  if (!clientId) {
    throw new DriveError(
      'config',
      'TODO(owner): إعداد مطلوب — أنشئ OAuth Client ID من Google Cloud Console (APIs & Services → Credentials → OAuth client → Web application، والـ Authorized origin: https://muslim-store.vercel.app) وحُطه في VITE_GOOGLE_CLIENT_ID بملف .env.',
    )
  }

  await loadGsi()
  const oauth2 = window.google?.accounts?.oauth2
  if (!oauth2) throw new DriveError('network', 'خدمة جوجل اتحمّلتش كاملة. حدّث الصفحة وجرّب تاني.')

  return new Promise<string>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: OAUTH_SCOPE,
      callback: (response) => {
        if (response.error || !response.access_token) {
          reject(
            new DriveError(
              'auth',
              response.error_description || 'مسموح الدخول لحساب جوجل مش تمّ. جرّب تاني واسمح بالوصول.',
            ),
          )
          return
        }
        cachedToken = response.access_token
        // GIS tokens last ~1 hour; refresh 60 s early.
        tokenExpiresAt = Date.now() + Math.max(60, (response.expires_in ?? 3600) - 60) * 1000
        resolve(cachedToken)
      },
      error_callback: (error) => {
        const type = error.type ?? ''
        reject(
          new DriveError(
            'auth',
            type === 'popup_closed' || type === 'popup_failed_to_open'
              ? 'نافذة جوجل اتقفلت قبل الموافقة. جرّب تاني.'
              : 'مسموح الدخول لحساب جوجل مش تمّ. جرّب تاني.',
          ),
        )
      },
    })
    // '' = show the chooser only when strictly needed; never force re-consent.
    client.requestAccessToken({ prompt: '' })
  })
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
  const token = getDriveToken() ?? (await requestDriveToken())
  return { Authorization: `Bearer ${token}` }
}

/** Find a Drive folder by name (files the app created) or create it. */
async function findOrCreateFolder(name: string): Promise<string> {
  const query = [
    `name = '${name.replaceAll("'", "\\'")}'`,
    "mimeType = 'application/vnd.google-apps.folder'",
    'trashed = false',
  ].join(' and ')
  const searchUrl = `https://www.googleapis.com/drive/v3/files?spaces=drive&fields=files(id)&q=${encodeURIComponent(query)}`

  const found = await driveFetch(searchUrl, { headers: await authorizedHeaders() })
  const foundBody = (await found.json()) as { files?: Array<{ id?: string }> }
  const existing = foundBody.files?.[0]?.id
  if (existing) return existing

  const created = await driveFetch('https://www.googleapis.com/drive/v3/files', {
    method: 'POST',
    headers: { ...(await authorizedHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, mimeType: 'application/vnd.google-apps.folder' }),
  })
  const createdBody = (await created.json()) as { id?: string }
  if (!createdBody.id) throw new DriveError('api', 'تعذّر إنشاء مجلد الصور في Drive.')
  return createdBody.id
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

  const token = getDriveToken() ?? (await requestDriveToken())

  let parentId: string | null = null
  if (opts?.folderName) parentId = await findOrCreateFolder(opts.folderName)

  const metadata: Record<string, unknown> = { name: file.name, mimeType: file.type }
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
      await requestDriveToken()
      return uploadOnce(file, opts)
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
