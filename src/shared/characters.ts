// Operações puras sobre o elenco (personagens, retratos e expressões) e a lista de mídias.

import type { Asset, AssetKind, Character, Project } from './types';
import { uid } from './util';

/** Cores sugeridas para o nome do personagem (as do protótipo). */
export const CHAR_COLORS = ['#C2566B', '#3F7FA6', '#B8892A', '#4F8A5F', '#7A64A8', '#C0643F'];

const BAD_NAME = /[:[\]()|]/;
const BAD_EXPR = /[,|[\]():]/;

/** Mensagem do problema com o nome do personagem, ou null se estiver ok. */
export function characterNameProblem(p: Project, name: string, exceptId?: string): string | null {
  if (!name.trim()) return 'Dê um nome ao personagem.';
  if (BAD_NAME.test(name)) return 'Não use os caracteres : [ ] ( ) | no nome (o roteiro usa eles).';
  const low = name.trim().toLowerCase();
  if (p.characters.some((c) => c.id !== exceptId && c.name.toLowerCase() === low)) return 'Já existe um personagem com esse nome.';
  return null;
}

/** Mensagem do problema com o nome de uma expressão, ou null. */
export function expressionNameProblem(c: Character, name: string, index: number): string | null {
  if (!name.trim()) return 'Dê um nome à expressão.';
  if (BAD_EXPR.test(name)) return 'Não use , | : [ ] ( ) no nome da expressão.';
  const low = name.trim().toLowerCase();
  if (c.sprites.some((s, i) => i !== index && s.expression.toLowerCase() === low)) return 'Já existe uma expressão com esse nome.';
  return null;
}

export function addCharacter(p: Project): { project: Project; id: string } {
  let k = 1;
  while (p.characters.some((c) => c.name === `Personagem ${k}`)) k++;
  const c: Character = {
    id: uid('c_'), name: `Personagem ${k}`, color: CHAR_COLORS[p.characters.length % CHAR_COLORS.length]!,
    portrait: null, sprites: [{ expression: 'normal', asset: null }],
  };
  return { project: { ...p, characters: [...p.characters, c] }, id: c.id };
}

type CharPatch = Partial<Pick<Character, 'name' | 'color' | 'portrait'>>;

export function updateCharacter(p: Project, id: string, patch: CharPatch): Project {
  const cur = p.characters.find((c) => c.id === id);
  if (!cur) return p;
  if (patch.name !== undefined && characterNameProblem(p, patch.name, id)) return p;
  const next = { ...cur, ...patch };
  return { ...p, characters: p.characters.map((c) => (c.id === id ? next : c)) };
}

const withChar = (p: Project, id: string, fn: (c: Character) => Character): Project => {
  const cur = p.characters.find((c) => c.id === id);
  return cur ? { ...p, characters: p.characters.map((c) => (c.id === id ? fn(cur) : c)) } : p;
};

/** Nova expressão vazia ("expressão 2", ...). */
export function addExpression(p: Project, id: string, asset: string | null = null): Project {
  return withChar(p, id, (c) => {
    let k = c.sprites.length + 1;
    while (c.sprites.some((s) => s.expression === `expressão ${k}`)) k++;
    return { ...c, sprites: [...c.sprites, { expression: `expressão ${k}`, asset }] };
  });
}

/** Renomeia a expressão e atualiza os comandos que a usavam. */
export function renameExpression(p: Project, id: string, index: number, name: string): Project {
  const c = p.characters.find((x) => x.id === id);
  const old = c?.sprites[index]?.expression;
  if (!c || old === undefined || expressionNameProblem(c, name, index)) return p;
  const q = withChar(p, id, (ch) => ({ ...ch, sprites: ch.sprites.map((s, i) => (i === index ? { ...s, expression: name } : s)) }));
  return {
    ...q,
    scenes: q.scenes.map((s) => ({
      ...s,
      commands: s.commands.map((cmd) =>
        (cmd.t === 'show' || cmd.t === 'expr') && cmd.char === id && cmd.expression === old ? { ...cmd, expression: name } : cmd),
    })),
  };
}

export function setExpressionAsset(p: Project, id: string, index: number, asset: string | null): Project {
  return withChar(p, id, (c) => ({ ...c, sprites: c.sprites.map((s, i) => (i === index ? { ...s, asset } : s)) }));
}

/** Remove a expressão; comandos que a usavam ficam com a expressão vazia (o editor avisa que falta escolher). */
export function removeExpression(p: Project, id: string, index: number): Project {
  const c = p.characters.find((x) => x.id === id);
  const old = c?.sprites[index]?.expression;
  if (!c || old === undefined) return p;
  const q = withChar(p, id, (ch) => ({ ...ch, sprites: ch.sprites.filter((_, i) => i !== index) }));
  return {
    ...q,
    scenes: q.scenes.map((s) => ({
      ...s,
      commands: s.commands.map((cmd) =>
        (cmd.t === 'show' || cmd.t === 'expr') && cmd.char === id && cmd.expression === old ? { ...cmd, expression: '' } : cmd),
    })),
  };
}

/** Cenas que usam o personagem (fala, mostrar, ocultar, expressão). */
export function characterUsage(p: Project, id: string): string[] {
  return p.scenes
    .filter((s) => s.commands.some((c) => (c.t === 'say' && c.who === id) || ((c.t === 'show' || c.t === 'hide' || c.t === 'expr') && c.char === id)))
    .map((s) => s.id);
}

/** Exclui o personagem e os comandos das cenas que o usam. */
export function deleteCharacter(p: Project, id: string): Project {
  if (!p.characters.some((c) => c.id === id)) return p;
  return {
    ...p,
    characters: p.characters.filter((c) => c.id !== id),
    scenes: p.scenes.map((s) => ({
      ...s,
      commands: s.commands.filter((c) => !((c.t === 'say' && c.who === id) || ((c.t === 'show' || c.t === 'hide' || c.t === 'expr') && c.char === id))),
    })),
  };
}

// ---------- mídias ----------

export function addAsset(p: Project, kind: AssetKind, name: string, file: string): { project: Project; id: string } {
  const a: Asset = { id: uid('a_'), kind, name, file };
  return { project: { ...p, assets: [...p.assets, a] }, id: a.id };
}

/** Nome de arquivo seguro e que não repete nenhum já usado (ex.: "Ana feliz.png" → "ana-feliz.png", "ana-feliz-2.png"). */
export function uniqueMediaName(original: string, taken: Iterable<string>): string {
  const used = new Set([...taken].map((t) => t.toLowerCase()));
  const dot = original.lastIndexOf('.');
  const ext = dot > 0 ? original.slice(dot).toLowerCase().replace(/[^.a-z0-9]/g, '') : '';
  const base = (dot > 0 ? original.slice(0, dot) : original)
    .normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'arquivo';
  let name = base + ext;
  for (let k = 2; used.has(name); k++) name = `${base}-${k}${ext}`;
  return name;
}
