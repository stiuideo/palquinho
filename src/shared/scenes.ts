// Operações sobre as cenas do projeto. Funções puras: recebem um projeto e
// devolvem um projeto novo (ou dados calculados), sem mexer na tela.

import type { Command, Project, Scene } from './types';
import { SCENE_COLORS, uid } from './util';

/** Tamanho de um nó de cena no mapa (o mesmo do protótipo). */
export const NODE_W = 190;
export const NODE_H = 68;

/** Uma ligação entre cenas no mapa. Sempre nasce de um comando. */
export interface SceneLink {
  from: string;
  to: string;
  label: string;
  commandId: string;
}

const optionLabel = (c: Extract<Command, { t: 'choice' }>, i: number, lang: string) =>
  c.options[i]?.text[lang]?.trim() || `opção ${i + 1}`;

/** Todas as ligações do projeto, na ordem dos comandos. */
export function sceneLinks(p: Project): SceneLink[] {
  const ids = new Set(p.scenes.map((s) => s.id));
  const out: SceneLink[] = [];
  const add = (from: string, to: string | null, label: string, commandId: string) => {
    if (to && ids.has(to)) out.push({ from, to, label, commandId });
  };
  for (const s of p.scenes)
    for (const c of s.commands) {
      if (c.t === 'goto') add(s.id, c.scene, 'ir para', c.id);
      else if (c.t === 'if') {
        add(s.id, c.then, 'se a condição valer', c.id);
        add(s.id, c.else, 'senão', c.id);
      } else if (c.t === 'choice') c.options.forEach((o, i) => add(s.id, o.goto, optionLabel(c, i, p.defaultLanguage), c.id));
    }
  return out;
}

/** Caixa ocupada no mapa: [x, y, largura, altura]. */
export type Rect = [number, number, number, number];

/**
 * Procura, em espiral a partir de (cx, cy), um lugar para uma caixa w x h
 * que não encoste em nenhuma das caixas ocupadas (com 30 px de folga).
 */
export function freeSpotFor(taken: Rect[], w: number, h: number, cx: number, cy: number): { x: number; y: number } {
  const gap = 30, stepX = w + gap, stepY = h + gap;
  const free = (x: number, y: number) =>
    taken.every(([tx, ty, tw, th]) => x + w + gap <= tx || tx + tw + gap <= x || y + h + gap <= ty || ty + th + gap <= y);
  const x0 = Math.round(cx - w / 2), y0 = Math.round(cy - h / 2);
  for (let ring = 0; ring < 40; ring++)
    for (let dx = -ring; dx <= ring; dx++)
      for (let dy = -ring; dy <= ring; dy++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
        const x = x0 + dx * stepX, y = y0 + dy * stepY;
        if (free(x, y)) return { x, y };
      }
  return { x: x0, y: y0 };
}

/** Lugar livre para uma cena nova, longe das outras cenas. */
export const freeSpot = (scenes: Scene[], cx: number, cy: number) =>
  freeSpotFor(scenes.map((s): Rect => [s.x, s.y, NODE_W, NODE_H]), NODE_W, NODE_H, cx, cy);

/** Cria uma cena vazia num lugar livre perto de (cx, cy). Devolve o projeto novo e o id. */
export function addScene(p: Project, cx: number, cy: number): { project: Project; id: string } {
  const id = uid('s_');
  const n = p.scenes.length;
  const used = new Set(p.scenes.map((s) => s.name));
  let k = 1;
  while (used.has(`Nova cena ${k}`)) k++;
  const scene: Scene = {
    id, name: `Nova cena ${k}`, ...freeSpot(p.scenes, cx, cy),
    color: SCENE_COLORS[n % SCENE_COLORS.length]!, commands: [],
  };
  return { project: { ...p, scenes: [...p.scenes, scene] }, id };
}

/** Muda uma cena (nome, posição…). */
export function updateScene(p: Project, id: string, patch: Partial<Omit<Scene, 'id'>>): Project {
  return { ...p, scenes: p.scenes.map((s) => (s.id === id ? { ...s, ...patch } : s)) };
}

/**
 * Exclui uma cena com seus comandos. As ligações que chegavam nela somem:
 * "Ir para" é removido; opções de escolha e condições ficam sem destino.
 * A cena inicial não pode ser excluída.
 */
export function deleteScene(p: Project, id: string): Project {
  if (id === p.start) throw new Error('A cena inicial não pode ser excluída.');
  return {
    ...p,
    scenes: p.scenes
      .filter((s) => s.id !== id)
      .map((s) => ({
        ...s,
        commands: s.commands
          .filter((c) => !(c.t === 'goto' && c.scene === id))
          .map((c): Command => {
            if (c.t === 'if') return { ...c, then: c.then === id ? '' : c.then, else: c.else === id ? null : c.else };
            if (c.t === 'choice') return { ...c, options: c.options.map((o) => (o.goto === id ? { ...o, goto: '' } : o)) };
            return c;
          }),
      })),
  };
}

/** Ligações agrupadas por par de cenas: no mapa, uma seta por par (rótulos juntos). */
export interface LinkPair {
  from: string;
  to: string;
  labels: string[];
}
export function linkPairs(p: Project): LinkPair[] {
  const map = new Map<string, LinkPair>();
  for (const l of sceneLinks(p)) {
    const key = `${l.from}>${l.to}`;
    const pair = map.get(key) ?? { from: l.from, to: l.to, labels: [] };
    if (!pair.labels.includes(l.label)) pair.labels.push(l.label);
    map.set(key, pair);
  }
  return [...map.values()];
}

/** Liga duas cenas: adiciona um "Ir para" no fim da cena de origem. */
export function addGotoLink(p: Project, from: string, to: string): Project {
  const s = p.scenes.find((x) => x.id === from);
  if (!s || from === to || !p.scenes.some((x) => x.id === to)) return p;
  return updateScene(p, from, { commands: [...s.commands, { id: uid('c_'), t: 'goto', scene: to }] });
}

/**
 * Remove a ligação de `from` para `to`, desfazendo os comandos que a criam:
 * "Ir para" sai; opções de escolha e condições ficam sem esse destino.
 */
export function removeLink(p: Project, from: string, to: string): Project {
  const s = p.scenes.find((x) => x.id === from);
  if (!s) return p;
  const commands = s.commands
    .filter((c) => !(c.t === 'goto' && c.scene === to))
    .map((c): Command => {
      if (c.t === 'if') return { ...c, then: c.then === to ? '' : c.then, else: c.else === to ? null : c.else };
      if (c.t === 'choice') return { ...c, options: c.options.map((o) => (o.goto === to ? { ...o, goto: '' } : o)) };
      return c;
    });
  return updateScene(p, from, { commands });
}
