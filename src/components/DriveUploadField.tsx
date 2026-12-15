import { useRef, useState } from 'react'
import {
  DriveError,
  deleteFromDrive,
  driveClientId,
  beginDriveAuth,
  consumeDriveRedirect,
  getDriveToken,
  uploadToDrive,
  validateImageFile,
} from '../features/admin/drive'
import { toDriveImageUrl } from '../lib/driveUrl'
import { markDriveReturn } from '../features/admin/productDraft'

export type DriveUploadMeta = {
  fileId: string | null
  name: string | null
  size: number | null
}

type Props = {
  /** Arabic field label, rendered above the control. */
  label: string
  /** Current image URL (empty/null when no photo is set). */
  value: string | null
  /** Called with the new URL (or null after removal) plus Drive metadata. */
  onChange: (url: string | null, meta: DriveUploadMeta) => void
  /** Optional Drive folder the photo is filed under. */
  folderName?: string
  /** Nested folders to create/reuse instead, e.g. [MUSLIM, category, product]. */
  folderPath?: string[]
  /** Desired file name in Drive (extension added when missing). */
  fileBaseName?: string
  /** Alt text stored with this image, shown under the preview and used on the <img>. */
  alt?: string
  disabled?: boolean
  /**
   * When true, removing an image that was uploaded in this same session also
   * deletes the Drive file. Keep it false while the parent form may already
   * have saved the URL somewhere else.
   */
  deleteOnRemove?: boolean
  className?: string
}

/**
 * Arabic RTL upload control for product photos stored in Google Drive.
 * Requests an OAuth token for the admin's own Google account when needed
 * (the token lives ~1 hour in memory; expired tokens simply re-prompt),
 * shows real upload progress, previews the result and allows removing it.
 * All states are keyboard-reachable and announced to screen readers.
 */
export default function DriveUploadField({
  label,
  value,
  onChange,
  folderName,
  folderPath,
  fileBaseName,
  alt,
  disabled = false,
  deleteOnRemove = false,
  className = '',
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  // The last accepted file, so a blocked Google popup can be retried from a fresh
  // click without making the admin pick the photo again.
  const [lastFile, setLastFile] = useState<File | null>(null)
  // The Drive file this component itself uploaded (never a URL that came from
  // the parent) — only that file is safe to delete on remove.
  const sessionUpload = useRef<{ id: string; url: string } | null>(null)
  const [phase, setPhase] = useState<'idle' | 'auth' | 'uploading'>('idle')
  const [progress, setProgress] = useState(0)
  // Google sends the admin back to this page with the token in the fragment.
  // Read it once on mount, before any other state is derived from it.
  const [redirect] = useState(() => consumeDriveRedirect())
  const [error, setError] = useState<string | null>(redirect?.kind === 'error' ? redirect.message : null)
  const [notice] = useState<string | null>(
    redirect?.kind === 'token' ? 'تم تسجيل الدخول بجوجل. اختار الصورة تاني عشان ترفعها.' : null,
  )
  const [authFailed, setAuthFailed] = useState(false)
  const [configMissing, setConfigMissing] = useState(false)
  // Preview src goes through the Drive helper so legacy `uc?export=view` URLs
  // saved in products.images still render; remember the exact src that failed
  // so a dead link shows a labelled box instead of a broken-image icon.
  const previewSrc = value ? toDriveImageUrl(value) : null
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const previewBroken = previewSrc !== null && failedSrc === previewSrc

  const busy = phase !== 'idle'
  // Known up-front from the env, or discovered when GIS refused to start.
  const missingConfigNow = configMissing || !driveClientId()

  function selectFile() {
    setError(null)
    inputRef.current?.click()
  }

  async function handleFile(file: File | undefined) {
    if (!file || disabled) return
    // Reset the input so picking the same file again still fires change.
    if (inputRef.current) inputRef.current.value = ''

    const invalid = validateImageFile(file)
    if (invalid) {
      setError(invalid)
      return
    }

    setError(null)
    setAuthFailed(false)
    setProgress(0)
    setLastFile(file)

    try {
      setPhase('auth')
      // No token (first use or the ~1h one expired) → same-tab Google consent.
      // The form draft is already saved, so the admin comes back to this spot.
      if (!getDriveToken()) {
        markDriveReturn()
        beginDriveAuth()
        return
      }

      setPhase('uploading')
      const result = await uploadToDrive(file, {
        folderName,
        folderPath,
        fileName: fileBaseName,
        onProgress: (fraction) => setProgress(Math.min(100, Math.round(fraction * 100))),
      })

      sessionUpload.current = { id: result.id, url: result.url }
      onChange(result.url, { fileId: result.id, name: result.name, size: result.size })
    } catch (err) {
      if (err instanceof DriveError) {
        if (err.code === 'config') setConfigMissing(true)
        setAuthFailed(err.code === 'auth')
        setError(err.message)
      } else {
        setError('حصل خطأ غير متوقع وقت الرفع. جرّب تاني.')
      }
    } finally {
      setPhase('idle')
      setProgress(0)
    }
  }

  function removeImage() {
    setError(null)
    const uploaded = sessionUpload.current
    if (deleteOnRemove && uploaded && uploaded.url === value) {
      // Best-effort: the field clears immediately; a failed delete only means
      // an orphaned file in the admin's own Drive, never a broken storefront.
      void deleteFromDrive(uploaded.id).catch(() => {})
      sessionUpload.current = null
    }
    onChange(null, { fileId: null, name: null, size: null })
  }

  const inputId = `drive-upload-${label.replace(/\s+/g, '-')}`
  const progressPct = Math.max(3, progress) // keep the bar visible at 0%

  return (
    <div className={className}>
      <span id={`${inputId}-label`} className="mb-1.5 block text-xs font-semibold">
        {label}
      </span>

      {missingConfigNow ? (
        <div
          role="note"
          className="border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] leading-6 text-amber-900"
        >
          TODO(owner): صور جوجل مش متظبطة بعد. محتاج <span dir="ltr">VITE_GOOGLE_CLIENT_ID</span> —
          أنشئه من Google Cloud Console ← APIs &amp; Services ← Credentials ← «OAuth client ID» من
          نوع Web application، وضيف Origin:{' '}
          <span dir="ltr">https://muslim-store.vercel.app</span>، وحُطه في ملف{' '}
          <span dir="ltr">.env</span>.
        </div>
      ) : (
        <div
          role="group"
          aria-labelledby={`${inputId}-label`}
          className="border border-sand bg-white p-3"
        >
          {value ? (
            <div className="flex items-start gap-3">
              {previewBroken || !previewSrc ? (
                <div
                  role="img"
                  aria-label="تعذّر عرض الصورة"
                  className="grid h-24 w-24 shrink-0 place-items-center border border-dashed border-coal/30 bg-bone px-1 text-center text-[10px] leading-4 text-coal/55"
                >
                  تعذّر عرض الصورة
                </div>
              ) : (
                <img
                  src={previewSrc}
                  alt={alt ? alt : `معاينة ${label}`}
                  className="h-24 w-24 shrink-0 border border-sand object-cover"
                  loading="lazy"
                  decoding="async"
                  onError={() => setFailedSrc(previewSrc)}
                />
              )}
              <div className="min-w-0 flex-1 space-y-2">
                {alt && (
                  <p className="truncate text-[11px] text-coal/70" title={alt}>
                    النص البديل: {alt}
                  </p>
                )}
                <p className="truncate text-[11px] text-coal/55" dir="ltr">
                  {value}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={selectFile}
                    disabled={disabled || busy}
                    className="min-h-9 border border-coal/20 px-3 py-1.5 text-[11px] font-semibold motion-safe:transition-colors hover:border-coal disabled:opacity-50"
                  >
                    استبدال الصورة
                  </button>
                  <button
                    type="button"
                    onClick={removeImage}
                    disabled={disabled || busy}
                    className="min-h-9 border border-rose-300 px-3 py-1.5 text-[11px] font-semibold text-rose-700 motion-safe:transition-colors hover:bg-rose-50 disabled:opacity-50"
                  >
                    إزالة الصورة
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={selectFile}
              disabled={disabled || busy}
              className="min-h-11 w-full border border-dashed border-coal/30 px-3 py-2 text-xs font-semibold motion-safe:transition-colors hover:border-coal disabled:opacity-50"
            >
              {phase === 'auth' ? 'بنفتح نافذة جوجل…' : phase === 'uploading' ? 'بيترفع…' : 'اختيار صورة من جوجل درايف'}
            </button>
          )}

          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(event) => void handleFile(event.target.files?.[0])}
          />

          {phase === 'uploading' && (
            <div className="mt-3">
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress}
                aria-label="نسبة رفع الصورة"
                className="h-1.5 w-full overflow-hidden bg-bone"
              >
                <div className="h-full bg-clay" style={{ width: `${progressPct}%` }} />
              </div>
              <p aria-live="polite" className="mt-1 text-[10px] text-coal/50">
                بيترفع… {progress}٪
              </p>
            </div>
          )}

          {phase === 'auth' && !value && (
            <p aria-live="polite" className="mt-2 text-[10px] text-coal/50">
              بنحوّلك لصفحة جوجل في نفس التاب…
            </p>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="mt-2 border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] leading-5 text-rose-800">
          {error}
        </p>
      )}

      {notice && (
        <p role="status" className="mt-2 border border-green-300 bg-green-50 px-3 py-2 text-[11px] leading-5 text-green-900">
          {notice}
        </p>
      )}

      {authFailed && lastFile && (
        <div className="mt-2 border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] leading-5 text-amber-900">
          <p>هتفتح صفحة جوجل في نفس التاب، وبعد الموافقة ارجع هنا واختار الصورة تاني.</p>
          <button
            type="button"
            onClick={() => void handleFile(lastFile ?? undefined)}
            disabled={busy || disabled}
            className="mt-2 min-h-9 border border-amber-400 bg-white px-3 py-1.5 font-semibold disabled:opacity-50"
          >
            افتح نافذة جوجل تاني
          </button>
        </div>
      )}

      <p className="mt-1.5 text-[10px] text-coal/45">
        JPG أو PNG أو WEBP — بحد أقصى 10 ميجا للصورة.
        {value ? '' : ' الصورة بتترفع على حساب جوجل بتاعك.'}
      </p>
    </div>
  )
}
