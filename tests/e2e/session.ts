import type { Page } from '@playwright/test'

/**
 * A stubbed signed-in customer for e2e runs.
 *
 * Two things make this less obvious than it looks:
 *
 * 1. The session lives in a **cookie**, not localStorage. This app builds its client
 *    with `createBrowserClient` from `@supabase/ssr`, which always manages the session
 *    through cookies. The value format is `base64-` + base64(JSON).
 * 2. The cookie **name** is the client's own storage key, derived from the Supabase
 *    URL. The test server points at `127.0.0.1:54321` while production points at the
 *    real project, so the key differs per environment. It is read from the running
 *    app instead of hardcoded, because a wrong key fails silently: the page simply
 *    renders signed out and the test fails somewhere much less obvious.
 */

/** A 1x1 transparent PNG, so the avatar path is exercised without a network fetch. */
export const AVATAR =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

export const CUSTOMER = {
  id: '11111111-2222-3333-4444-555555555555',
  email: 'ahmed@example.com',
  fullName: 'أحمد المسلم',
}

function sessionPayload(avatar: string | null) {
  return {
    access_token: 'stub-access-token',
    refresh_token: 'stub-refresh-token',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: {
      id: CUSTOMER.id,
      aud: 'authenticated',
      role: 'authenticated',
      email: CUSTOMER.email,
      email_confirmed_at: '2026-11-01T10:00:00Z',
      phone: '',
      confirmed_at: '2026-11-01T10:00:00Z',
      last_sign_in_at: '2026-12-01T10:00:00Z',
      created_at: '2026-11-01T10:00:00Z',
      updated_at: '2026-11-01T10:00:00Z',
      app_metadata: { provider: 'google', providers: ['google'] },
      user_metadata: {
        full_name: CUSTOMER.fullName,
        name: CUSTOMER.fullName,
        avatar_url: avatar,
        email: CUSTOMER.email,
      },
      identities: [],
    },
  }
}

/**
 * Writes a signed-in session into the browser and reloads into it.
 *
 * Call this *after* any `page.route` stubs are installed: it loads the app once to
 * read the storage key, and that first load should already be stubbed.
 */
export async function signInAsCustomer(page: Page, options: { avatar?: string | null } = {}): Promise<void> {
  const avatar = options.avatar === undefined ? AVATAR : options.avatar
  await page.goto('/')
  const storageKey = await page.evaluate(async () => {
    const mod = (await import('/src/lib/supabase.ts')) as {
      getSupabase: () => { auth: { storageKey: string } } | null
    }
    return mod.getSupabase()?.auth.storageKey ?? null
  })
  if (!storageKey) throw new Error('the app has no Supabase client to sign in to')

  const value = `base64-${Buffer.from(JSON.stringify(sessionPayload(avatar))).toString('base64')}`
  const origin = new URL(page.url()).origin
  await page.context().addCookies([{ name: storageKey, value, url: origin }])
  await page.reload()

  // Wait for the session to actually be live before handing back. `useCustomerSession`
  // resolves `getSession()` asynchronously, so a test that navigates straight away can
  // race the first render and see a signed-out page. The signed-in control only exists
  // once the session is in state, which makes it the honest signal to wait on.
  await page.locator('.muslim-account').waitFor({ state: 'visible', timeout: 15_000 })
}
