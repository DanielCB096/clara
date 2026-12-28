import { defineConfig } from '@playwright/test';

// Pruebas de interfaz de Clara.
// Usan el Chrome/Edge instalado en la máquina (channel 'chrome') para no
// depender de descargar navegadores. Si no hay Chrome, cambia a 'msedge'
// o ejecuta `npx playwright install chromium` y usa 'chromium'.
export default defineConfig({
  testDir: './e2e',
  timeout: 45000,
  expect: { timeout: 7000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173',
    channel: 'chrome',
    headless: true,
    viewport: { width: 430, height: 900 },
    locale: 'es-MX',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'node server.mjs',
    url: 'http://localhost:4173',
    reuseExistingServer: true,
    timeout: 30000,
  },
});
