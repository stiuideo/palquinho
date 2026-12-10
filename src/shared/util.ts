import { PROJECT_VERSION, type Project } from './types';

/** Cores das cenas no mapa, usadas em sequência ao criar cenas novas. */
export const SCENE_COLORS = ['#8DB596', '#EBC25B', '#E59AA4', '#7FA8C9', '#A99BC9'];

/** Gera um id curto e único, ex.: "s_k3f9x2a1". */
export function uid(prefix = ''): string {
  const r = crypto.getRandomValues(new Uint32Array(2));
  return prefix + r[0]!.toString(36) + r[1]!.toString(36).slice(0, 4);
}

/** Projeto novo: uma cena inicial vazia, português brasileiro como idioma padrão. */
export function createBlankProject(name: string): Project {
  const start = uid('s_');
  return {
    format: 'palquinho',
    version: PROJECT_VERSION,
    name,
    defaultLanguage: 'pt-BR',
    languages: ['pt-BR'],
    start,
    scenes: [{ id: start, name: 'Início', x: 80, y: 120, color: SCENE_COLORS[0]!, commands: [] }],
    characters: [],
    variables: [],
    assets: [],
    notes: [],
    zones: [],
  };
}
