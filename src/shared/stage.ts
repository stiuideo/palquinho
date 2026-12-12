// Como o palco fica depois de cada comando da cena (usado na prévia do editor).
// Considera só os comandos da própria cena: o palco começa vazio.

import type { Project } from './types';

export interface StageChar { char: string; expression: string; x: number; y: number; scale: number }
export interface StageLine { who: string | null; text: string }
export interface StageState {
  bg: string | null;
  chars: StageChar[];
  /** Última fala até aqui (null depois de uma escolha ou se ainda não houve). */
  line: StageLine | null;
}

/** Estado do palco logo depois do comando de índice `upto` (-1 = antes de tudo). */
export function stageAt(p: Project, sceneId: string, upto: number): StageState {
  const st: StageState = { bg: null, chars: [], line: null };
  const cmds = p.scenes.find((s) => s.id === sceneId)?.commands ?? [];
  for (const c of cmds.slice(0, Math.max(0, upto + 1))) {
    switch (c.t) {
      case 'bg':
        st.bg = c.asset;
        break;
      case 'show': {
        const next = { char: c.char, expression: c.expression, x: c.x, y: c.y, scale: c.scale };
        st.chars = st.chars.some((x) => x.char === c.char) ? st.chars.map((x) => (x.char === c.char ? next : x)) : [...st.chars, next];
        break;
      }
      case 'hide':
        st.chars = st.chars.filter((x) => x.char !== c.char);
        break;
      case 'expr':
        st.chars = st.chars.map((x) => (x.char === c.char ? { ...x, expression: c.expression } : x));
        break;
      case 'say':
        st.line = { who: c.who, text: c.text[p.defaultLanguage] ?? Object.values(c.text)[0] ?? '' };
        break;
      case 'choice':
        st.line = null;
        break;
      default:
        break;
    }
  }
  return st;
}
