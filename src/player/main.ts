// Ponto de entrada do jogo exportado. O index.html define window.PALQUINHO_GAME antes deste arquivo.

import type { Project } from '../shared/types';
import { createPlayer } from './player';
import './player.css';

export interface GameData {
  project: Project;
  /** Id da mídia → endereço (arquivo em media/ ou dados embutidos). */
  media: Record<string, string>;
}

declare global {
  interface Window { PALQUINHO_GAME?: GameData }
}

const game = window.PALQUINHO_GAME;
const root = document.getElementById('game');
if (game && root) {
  let storage: Storage | null = null;
  try { storage = window.localStorage; } catch { /* navegador sem acesso: joga sem salvar */ }
  createPlayer(root, { project: game.project, mode: 'game', storage, resolve: (id) => game.media[id] ?? null });
}
