import type { Project } from './types';

export const uid = (prefix = 'x') => prefix + Math.random().toString(36).slice(2, 9);

/** Normaliza para comparar nomes sem acento e sem diferença de maiúsculas. */
export const norm = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export function hashString(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

const MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  mp3: 'audio/mpeg',
};
export const extOf = (file: string) => file.split('.').pop()?.toLowerCase() ?? '';
export const mimeOf = (file: string) => MIME[extOf(file)] ?? 'application/octet-stream';
export const kindOf = (file: string): 'image' | 'audio' | null => {
  const m = mimeOf(file);
  return m.startsWith('image/') ? 'image' : m.startsWith('audio/') ? 'audio' : null;
};

export function createBlankProject(name = 'Meu primeiro diorama'): Project {
  const first = uid('s_');
  return {
    version: 1,
    name,
    defaultLanguage: 'pt-BR',
    languages: ['pt-BR'],
    start: first,
    characters: [],
    variables: [],
    scenes: [{ id: first, name: 'Início', x: 40, y: 80, commands: [] }],
    assets: [],
  };
}
