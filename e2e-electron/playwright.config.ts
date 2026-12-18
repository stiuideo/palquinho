import { defineConfig } from '@playwright/test';

// Testes do app de desktop (Electron). Rodam a partir de dist/ e dist-electron/ já montados.
export default defineConfig({ testDir: '.', timeout: 60_000, workers: 1, reporter: 'list' });
