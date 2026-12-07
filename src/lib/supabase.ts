import { createBrowserClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'

// This app is a Vite SPA (D1), so only the browser client is used.
// The publishable key is public by design; the service-role key never reaches the browser.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined

let client: SupabaseClient | null = null

/** Lazily creates the singleton browser client. Returns null when env is missing. */
export function getSupabase(): SupabaseClient | null {
  if (!url || !key) return null
  if (!client) client = createBrowserClient(url, key)
  return client
}

/**
 * The browser client, created on first property access rather than at import.
 *
 * Building it eagerly at module scope meant the call ran while module bindings
 * were still initialising. The bundler had split `@supabase/ssr` and
 * `@supabase/supabase-js` into chunks that import each other, so the factory was
 * still undefined and the whole app died on load with `t is not a function`.
 * Deferring to first use keeps the chunk graph harmless: by the time anything
 * touches `supabase.auth` or `supabase.functions`, initialisation has finished.
 */
export const supabase: SupabaseClient = new Proxy({} as SupabaseClient, {
  get(_target, property, receiver) {
    const instance = getSupabase()
    if (!instance) {
      throw new Error('backend-not-configured')
    }
    return Reflect.get(instance, property, receiver)
  },
})

export function hasBackend(): boolean {
  return Boolean(url && key)
}
