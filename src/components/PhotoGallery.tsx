import { useRef, useState } from 'react'
import type { ReactNode } from 'react'

/**
 * Photo viewer with arrows, swipe, a counter and thumbnails. Used by the
 * product page and by a multi-product offer, where the photos come from every
 * member product.
 */
export function PhotoGallery({
  images,
  alt,
  fallback,
  aspectClassName = 'aspect-[4/5]',
}: {
  images: string[]
  alt: string
  /** Shown when there is no photo (or the current one failed to load). */
  fallback?: ReactNode
  aspectClassName?: string
}) {
  const [index, setIndex] = useState(0)
  const [broken, setBroken] = useState<string | null>(null)
  const touchStart = useRef<number | null>(null)

  const current = Math.min(index, Math.max(0, images.length - 1))
  const photo = images[current] ?? null

  function move(delta: number) {
    if (images.length < 2) return
    setIndex((value) => (value + delta + images.length) % images.length)
  }

  return (
    <div>
      <div
        className={`relative flex ${aspectClassName} items-center justify-center overflow-hidden bg-[#E6DCCB]`}
        onTouchStart={(event) => {
          touchStart.current = event.touches[0]?.clientX ?? null
        }}
        onTouchEnd={(event) => {
          if (touchStart.current === null || images.length < 2) return
          const delta = (event.changedTouches[0]?.clientX ?? 0) - touchStart.current
          if (Math.abs(delta) > 40) move(delta < 0 ? 1 : -1)
          touchStart.current = null
        }}
      >
        {photo && broken !== photo ? (
          <img
            key={photo}
            src={photo}
            alt={alt}
            onError={() => setBroken(photo)}
            className="h-full w-full object-contain"
            loading="eager"
            decoding="async"
          />
        ) : (
          (fallback ?? null)
        )}

        {images.length > 1 && (
          <>
            <button
              type="button"
              aria-label="الصورة السابقة"
              onClick={() => move(-1)}
              className="absolute start-2 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-xl shadow-sm"
            >
              ›
            </button>
            <button
              type="button"
              aria-label="الصورة التالية"
              onClick={() => move(1)}
              className="absolute end-2 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-xl shadow-sm"
            >
              ‹
            </button>
            <span className="absolute bottom-2 start-1/2 -translate-x-1/2 rounded-full bg-white/85 px-2 py-0.5 font-mono text-[10px] text-coal/70">
              {current + 1} / {images.length}
            </span>
          </>
        )}
      </div>

      {images.length > 1 && (
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {images.map((src, item) => (
            <button
              key={`${src}-${item}`}
              type="button"
              onClick={() => setIndex(item)}
              aria-label={`صورة ${item + 1}`}
              aria-pressed={item === current}
              className={`h-16 w-14 shrink-0 border bg-white ${item === current ? 'border-coal' : 'border-sand'}`}
            >
              <img src={src} alt="" className="h-full w-full object-contain" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
