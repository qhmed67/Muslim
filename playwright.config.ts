import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  use: {
    baseURL: 'http://localhost:5174',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'mobile-rtl',
      use: { ...devices['Pixel 5'], viewport: { width: 360, height: 740 }, locale: 'ar', reducedMotion: 'no-preference' },
    },
    {
      name: 'mobile-reduced',
      use: { ...devices['Pixel 5'], viewport: { width: 360, height: 740 }, locale: 'ar', reducedMotion: 'reduce' },
    },
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 }, locale: 'ar', reducedMotion: 'no-preference' },
    },
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5174',
    env: {
      ...process.env,
      VITE_SUPABASE_URL: 'http://127.0.0.1:54321',
      VITE_SUPABASE_ANON_KEY: 'playwright-public-test-key',
      VITE_TURNSTILE_SITE_KEY: '',
    },
    reuseExistingServer: false,
  },
})
