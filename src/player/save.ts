// Salvamento automático do jogo, no navegador do jogador (localStorage).
// Uma versão nova do jogo descarta o progresso antigo.

import type { GameState } from '../shared/engine';
import type { Project } from '../shared/types';

/** Muda sempre que o conteúdo do jogo muda. */
export function buildIdOf(project: Project): string {
  const s = JSON.stringify(project);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36) + s.length.toString(36);
}

/** Chave por jogo: o itch.io serve vários jogos no mesmo endereço. A cena inicial tem id único. */
const keyOf = (project: Project) => `palquinho:save:${project.start}`;

export class AutoSave {
  private key: string;
  private build: string;
  constructor(project: Project, private storage: Storage | null) {
    this.key = keyOf(project);
    this.build = buildIdOf(project);
  }
  load(): GameState | null {
    try {
      const raw = this.storage?.getItem(this.key);
      if (!raw) return null;
      const data = JSON.parse(raw) as { build: string; state: GameState };
      if (data.build === this.build) return data.state;
      this.clear(); // versão antiga do jogo
    } catch { /* salvamento estragado ou navegador sem acesso: começa do zero */ }
    return null;
  }
  save(state: GameState) {
    try { this.storage?.setItem(this.key, JSON.stringify({ build: this.build, state })); } catch { /* cheio ou bloqueado */ }
  }
  clear() {
    try { this.storage?.removeItem(this.key); } catch { /* idem */ }
  }
}
