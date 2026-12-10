// Confere um projeto campo a campo e devolve uma cópia limpa, sempre com as
// chaves na mesma ordem. Campos que faltam e são opcionais ganham um valor
// padrão; campos com tipo errado viram um erro que diz onde está o problema.

import type {
  Asset, Assign, ChoiceOption, Character, CmpOp, Command, Cond, L10n, Note,
  Project, Scene, SetOp, Sprite, Value, Variable, VarType, Zone,
} from './types';
import { PROJECT_VERSION } from './types';
import { SCENE_COLORS } from './util';

type Fail = (path: string, msg: string) => Error;
type Obj = Record<string, unknown>;

const CMP_OPS: CmpOp[] = ['==', '!=', '>', '>=', '<', '<=', 'has', '!has'];
const SET_OPS: SetOp[] = ['=', '+=', '-=', 'toggle'];
const VAR_TYPES: VarType[] = ['number', 'boolean', 'text', 'list'];

export function readProject(raw: Obj, fail: Fail): Project {
  const r = new Reader(fail);
  const defaultLanguage = r.str(raw, 'defaultLanguage', 'projeto', 'pt-BR');
  const scenes = r.list(raw, 'scenes', 'projeto', (v, p) => r.scene(v, p));
  if (scenes.length === 0) throw fail('projeto', 'o projeto precisa ter pelo menos uma cena.');
  r.uniqueIds(scenes, 'cenas');
  const start = r.str(raw, 'start', 'projeto', '');
  const characters = r.list(raw, 'characters', 'projeto', (v, p) => r.character(v, p), []);
  const variables = r.list(raw, 'variables', 'projeto', (v, p) => r.variable(v, p), []);
  const assets = r.list(raw, 'assets', 'projeto', (v, p) => r.asset(v, p), []);
  const notes = r.list(raw, 'notes', 'projeto', (v, p) => r.note(v, p), []);
  const zones = r.list(raw, 'zones', 'projeto', (v, p) => r.zone(v, p), []);
  r.uniqueIds(characters, 'personagens');
  r.uniqueIds(variables, 'variáveis');
  r.uniqueIds(assets, 'mídias');
  return {
    format: 'palquinho',
    version: PROJECT_VERSION,
    name: r.str(raw, 'name', 'projeto', 'Sem nome'),
    defaultLanguage,
    languages: r.list(raw, 'languages', 'projeto', (v, p) => r.asString(v, p), [defaultLanguage]),
    // Cena inicial inexistente? Usa a primeira cena.
    start: scenes.some((s) => s.id === start) ? start : scenes[0]!.id,
    scenes,
    characters,
    variables,
    assets,
    notes,
    zones,
  };
}

class Reader {
  constructor(private fail: Fail) {}

  // ---------- básicos ----------

  obj(v: unknown, path: string): Obj {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw this.fail(path, 'deveria ser um objeto.');
    return v as Obj;
  }
  asString(v: unknown, path: string): string {
    if (typeof v !== 'string') throw this.fail(path, 'deveria ser um texto.');
    return v;
  }
  str(o: Obj, key: string, path: string, def?: string): string {
    const v = o[key];
    if (v === undefined && def !== undefined) return def;
    if (typeof v !== 'string') throw this.fail(path, `o campo "${key}" deveria ser um texto.`);
    return v;
  }
  /** Texto ou null (null = vazio, ex.: sem imagem escolhida). */
  ref(o: Obj, key: string, path: string): string | null {
    const v = o[key];
    if (v === undefined || v === null) return null;
    if (typeof v !== 'string') throw this.fail(path, `o campo "${key}" deveria ser um texto ou vazio.`);
    return v;
  }
  num(o: Obj, key: string, path: string, def?: number): number {
    const v = o[key];
    if (v === undefined && def !== undefined) return def;
    if (typeof v !== 'number' || !Number.isFinite(v)) throw this.fail(path, `o campo "${key}" deveria ser um número.`);
    return v;
  }
  oneOf<T extends string>(o: Obj, key: string, path: string, options: readonly T[], def?: T): T {
    const v = o[key];
    if (v === undefined && def !== undefined) return def;
    if (!options.includes(v as T)) throw this.fail(path, `o campo "${key}" tem um valor desconhecido (${JSON.stringify(v)}).`);
    return v as T;
  }
  list<T>(o: Obj, key: string, path: string, item: (v: unknown, p: string) => T, def?: T[]): T[] {
    const v = o[key];
    if (v === undefined && def !== undefined) return def;
    if (!Array.isArray(v)) throw this.fail(path, `o campo "${key}" deveria ser uma lista.`);
    return v.map((x, i) => item(x, `${path} › ${key}[${i + 1}]`));
  }
  l10n(o: Obj, key: string, path: string): L10n {
    const v = o[key] ?? {};
    const src = this.obj(v, `${path} › ${key}`);
    const out: L10n = {};
    for (const lang of Object.keys(src).sort()) out[lang] = this.asString(src[lang], `${path} › ${key} › ${lang}`);
    return out;
  }
  uniqueIds(items: { id: string }[], what: string) {
    const seen = new Set<string>();
    for (const it of items) {
      if (seen.has(it.id)) throw this.fail(what, `o id "${it.id}" aparece mais de uma vez.`);
      seen.add(it.id);
    }
  }
  value(v: unknown, path: string): Value {
    if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') return v;
    if (Array.isArray(v)) return v.map((x, i) => this.asString(x, `${path}[${i + 1}]`));
    throw this.fail(path, 'valor inválido.');
  }

  // ---------- partes do projeto ----------

  scene(v: unknown, path: string): Scene {
    const o = this.obj(v, path);
    const id = this.str(o, 'id', path);
    const name = this.str(o, 'name', path, 'Cena');
    const p = `cena "${name}"`;
    const commands = this.list(o, 'commands', p, (c, cp) => this.command(c, cp), []);
    this.uniqueIds(commands, `${p} › comandos`);
    return { id, name, x: this.num(o, 'x', p, 0), y: this.num(o, 'y', p, 0), color: this.str(o, 'color', p, SCENE_COLORS[0]!), commands };
  }

  command(v: unknown, path: string): Command {
    const o = this.obj(v, path);
    const id = this.str(o, 'id', path);
    const t = o.t;
    switch (t) {
      case 'say':
        return { id, t, who: this.ref(o, 'who', path), text: this.l10n(o, 'text', path) };
      case 'bg':
        return {
          id, t, asset: this.ref(o, 'asset', path),
          transition: this.oneOf(o, 'transition', path, ['cut', 'dissolve', 'slide-left', 'slide-right'] as const, 'cut'),
          duration: this.num(o, 'duration', path, 0.5),
        };
      case 'show':
        return {
          id, t, char: this.str(o, 'char', path), expression: this.str(o, 'expression', path, ''),
          x: this.num(o, 'x', path, 50), y: this.num(o, 'y', path, 0), scale: this.num(o, 'scale', path, 1),
        };
      case 'hide':
        return { id, t, char: this.str(o, 'char', path) };
      case 'expr':
        return { id, t, char: this.str(o, 'char', path), expression: this.str(o, 'expression', path) };
      case 'music':
      case 'ambient':
        return {
          id, t, action: this.oneOf(o, 'action', path, ['play', 'stop'] as const),
          asset: this.ref(o, 'asset', path), fade: this.num(o, 'fade', path, 1),
        };
      case 'sfx':
        return { id, t, asset: this.ref(o, 'asset', path) };
      case 'choice':
        return { id, t, options: this.list(o, 'options', path, (x, p) => this.option(x, p)) };
      case 'set':
        return { id, t, assign: this.assign(o.assign, `${path} › assign`) };
      case 'if':
        return {
          id, t, cond: this.cond(o.cond, `${path} › cond`),
          then: this.str(o, 'then', path, ''), else: this.ref(o, 'else', path),
        };
      case 'goto':
        return { id, t, scene: this.str(o, 'scene', path, '') };
      case 'fx':
        return {
          id, t, effect: this.oneOf(o, 'effect', path, ['shake', 'flash', 'fade-out', 'fade-in'] as const),
          duration: this.num(o, 'duration', path, 0.5),
        };
      case 'curtain':
        return {
          id, t, kind: this.oneOf(o, 'kind', path, ['fade', 'wipe-left', 'wipe-right'] as const, 'fade'),
          duration: this.num(o, 'duration', path, 1),
        };
      case 'end':
        return { id, t };
      default:
        throw this.fail(path, `tipo de comando desconhecido (${JSON.stringify(t)}).`);
    }
  }

  option(v: unknown, path: string): ChoiceOption {
    const o = this.obj(v, path);
    const out: ChoiceOption = { text: this.l10n(o, 'text', path), goto: this.str(o, 'goto', path, '') };
    if (o.if !== undefined) out.if = this.cond(o.if, `${path} › if`);
    if (o.set !== undefined) out.set = this.list(o, 'set', path, (x, p) => this.assign(x, p));
    return out;
  }

  assign(v: unknown, path: string): Assign {
    const o = this.obj(v, path);
    const out: Assign = { var: this.str(o, 'var', path), op: this.oneOf(o, 'op', path, SET_OPS) };
    if (o.value !== undefined) out.value = this.value(o.value, `${path} › value`);
    return out;
  }

  cond(v: unknown, path: string): Cond {
    const o = this.obj(v, path);
    if ('all' in o) return { all: this.list(o, 'all', path, (x, p) => this.cond(x, p)) };
    if ('any' in o) return { any: this.list(o, 'any', path, (x, p) => this.cond(x, p)) };
    if ('not' in o) return { not: this.cond(o.not, `${path} › not`) };
    return {
      var: this.str(o, 'var', path),
      op: this.oneOf(o, 'op', path, CMP_OPS),
      value: this.value(o.value, `${path} › value`),
    };
  }

  character(v: unknown, path: string): Character {
    const o = this.obj(v, path);
    const name = this.str(o, 'name', path, 'Personagem');
    const p = `personagem "${name}"`;
    return {
      id: this.str(o, 'id', p),
      name,
      color: this.str(o, 'color', p, '#34303A'),
      portrait: this.ref(o, 'portrait', p),
      sprites: this.list(o, 'sprites', p, (x, sp): Sprite => {
        const s = this.obj(x, sp);
        return { expression: this.str(s, 'expression', sp), asset: this.ref(s, 'asset', sp) };
      }, []),
    };
  }

  variable(v: unknown, path: string): Variable {
    const o = this.obj(v, path);
    const name = this.str(o, 'name', path);
    const p = `variável "${name}"`;
    const type = this.oneOf(o, 'type', p, VAR_TYPES);
    const initial = this.value(o.initial, `${p} › initial`);
    const ok =
      (type === 'number' && typeof initial === 'number') ||
      (type === 'boolean' && typeof initial === 'boolean') ||
      (type === 'text' && typeof initial === 'string') ||
      (type === 'list' && Array.isArray(initial));
    if (!ok) throw this.fail(p, 'o valor inicial não combina com o tipo da variável.');
    return { id: this.str(o, 'id', p), name, type, initial };
  }

  asset(v: unknown, path: string): Asset {
    const o = this.obj(v, path);
    return {
      id: this.str(o, 'id', path),
      kind: this.oneOf(o, 'kind', path, ['image', 'audio'] as const),
      name: this.str(o, 'name', path),
      file: this.str(o, 'file', path),
    };
  }

  note(v: unknown, path: string): Note {
    const o = this.obj(v, path);
    return {
      id: this.str(o, 'id', path), x: this.num(o, 'x', path, 0), y: this.num(o, 'y', path, 0),
      text: this.str(o, 'text', path, ''), color: this.str(o, 'color', path, '#F2D88E'),
    };
  }

  zone(v: unknown, path: string): Zone {
    const o = this.obj(v, path);
    return {
      id: this.str(o, 'id', path), x: this.num(o, 'x', path, 0), y: this.num(o, 'y', path, 0),
      w: this.num(o, 'w', path, 300), h: this.num(o, 'h', path, 200),
      title: this.str(o, 'title', path, ''), color: this.str(o, 'color', path, '#8DB596'),
    };
  }
}
