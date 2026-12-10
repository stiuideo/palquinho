import { defineConfig } from '@playwright/test';

// Usa o Google Chrome já instalado na máquina (não baixa navegadores).
export default defineConfig({
  testDir: 'e2e',
  use: { baseURL: 'http://localhost:4173', channel: 'chrome' },
  webServer: { command: 'npm run preview', port: 4173, reuseExistingServer: true },
});
