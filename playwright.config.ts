import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  timeout: 110_000,
  workers: 1,
  use: {
    baseURL: process.env.BASE_URL ?? 'http://localhost:4400',
    channel: 'chrome',
    viewport: { width: 1280, height: 800 },
    video: 'on',
    launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] },
  },
  webServer: process.env.BASE_URL ? undefined : { command: 'npm run dev', url: 'http://localhost:4400', reuseExistingServer: true },
});
