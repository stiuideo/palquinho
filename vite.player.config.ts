import { defineConfig } from 'vite';

// Monta a tela do jogo sozinha (sem o editor) em player-dist/: player.js e player.css.
// A exportação copia esses dois textos para dentro do index.html do jogo.
// As fontes entram dentro do CSS (assetsInlineLimit), para o jogo ser um arquivo só.
export default defineConfig({
  build: {
    outDir: 'player-dist',
    emptyOutDir: true,
    assetsInlineLimit: 1024 * 1024,
    lib: { entry: 'src/player/main.ts', formats: ['iife'], name: 'Palquinho', fileName: () => 'player.js', cssFileName: 'player' },
  },
});
