import type { GameData } from '../shared/types';
import { startGame } from './player';

export { startGame };

/** Ponto de entrada do jogo exportado. */
export function boot(root: HTMLElement, game: GameData) {
  return startGame(root, { game, resolve: (id) => game.assetUrls[id] });
}
