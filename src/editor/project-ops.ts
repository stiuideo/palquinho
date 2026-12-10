// Operações que mexem em várias partes do projeto ao mesmo tempo.
import type { Assign, Cond, Project } from '../shared/types';

const renameInCond = (c: Cond | undefined, from: string, to: string) => {
  if (!c) return;
  if ('all' in c) c.all.forEach((x) => renameInCond(x, from, to));
  else if ('any' in c) c.any.forEach((x) => renameInCond(x, from, to));
  else if ('not' in c) renameInCond(c.not, from, to);
  else if (c.var === from) c.var = to;
};
const renameInAssign = (a: Assign, from: string, to: string) => {
  if (a.var === from) a.var = to;
};

export function renameVariable(p: Project, from: string, to: string) {
  for (const s of p.scenes)
    for (const c of s.commands) {
      if (c.t === 'set') renameInAssign(c.assign, from, to);
      else if (c.t === 'if') renameInCond(c.cond, from, to);
      else if (c.t === 'choice')
        for (const o of c.options) {
          renameInCond(o.if, from, to);
          o.set?.forEach((a) => renameInAssign(a, from, to));
        }
    }
}

export function deleteScene(p: Project, id: string) {
  p.scenes = p.scenes.filter((s) => s.id !== id);
  if (p.start === id) p.start = p.scenes[0]?.id ?? '';
  for (const s of p.scenes)
    for (const c of s.commands) {
      if (c.t === 'goto' && c.scene === id) c.scene = '';
      else if (c.t === 'if') {
        if (c.then === id) c.then = '';
        if (c.else === id) c.else = undefined;
      } else if (c.t === 'choice') for (const o of c.options) if (o.goto === id) o.goto = '';
    }
}

export function deleteCharacter(p: Project, id: string) {
  p.characters = p.characters.filter((c) => c.id !== id);
  for (const s of p.scenes) {
    s.commands = s.commands.filter((c) => !('char' in c && c.char === id));
    for (const c of s.commands) if (c.t === 'say' && c.who === id) c.who = null;
  }
}

export function deleteAsset(p: Project, id: string) {
  p.assets = p.assets.filter((a) => a.id !== id);
  for (const ch of p.characters) {
    ch.sprites = ch.sprites.filter((s) => s.asset !== id);
    if (ch.portrait === id) ch.portrait = undefined;
  }
  for (const s of p.scenes)
    s.commands = s.commands.filter((c) => {
      if (c.t === 'bg' && c.asset === id) c.asset = null;
      if ((c.t === 'music' || c.t === 'ambient') && c.asset === id) c.asset = undefined;
      return !(c.t === 'sfx' && c.asset === id);
    });
}
