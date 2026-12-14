// Sugestões do Tab no roteiro: personagens, comandos, variáveis, mídias, cenas, expressões, operações e valores.

import { CMP_BY_TYPE, setOpsFor } from '../conditions';
import type { Project, VarType } from '../types';
import { listItems } from '../variables';
import { fold, quote, refName } from './text';

export interface Suggestion {
  label: string;
  /** Texto que substitui o pedaço digitado. */
  insert: string;
}
export interface Completion {
  /** Faixa do texto (posições absolutas) que a sugestão substitui. */
  from: number;
  to: number;
  items: Suggestion[];
  /** O contexto já espera um nome aqui (aparece sem o usuário apertar Tab). */
  expecting: boolean;
}

const KEYWORDS = ['fundo', 'mostrar', 'ocultar', 'expressão', 'música', 'parar', 'ambiente', 'efeito', 'ir', 'se', 'tremer', 'flash', 'escurecer', 'clarear', 'cortina', 'fim'];
const BG_TRANSITIONS = ['corte', 'dissolver', 'deslizar-esquerda', 'deslizar-direita'];
const CURTAINS = ['escurecer', 'esquerda', 'direita'];
const MAX = 8;

const word = (s: string) => ({ label: s, insert: s });

/** Filtra por prefixo (primeiro) e por trecho (depois), sem acento nem maiúscula. */
function rank(frag: string, items: Suggestion[]): Suggestion[] {
  const f = fold(frag.trim());
  if (!f) return items.slice(0, MAX);
  const pre = items.filter((i) => fold(i.label).startsWith(f));
  const mid = items.filter((i) => !fold(i.label).startsWith(f) && fold(i.label).includes(f));
  return [...pre, ...mid].filter((i) => fold(i.label) !== f || i.insert !== i.label).slice(0, MAX);
}

const named = (list: { id: string; name: string }[]): Suggestion[] =>
  list.filter((x) => x.name.trim()).map((x) => ({ label: x.name, insert: refName(list, x.id) }));

/** Texto antes do cursor, dividido em "cláusula" atual: o que vem depois do último ~, se, e, ou, ( ou ;. */
function clause(before: string): { start: number; kind: 'cond' | 'assign'; text: string } | null {
  const isAssignLine = /^\s*~/.test(before) || /\|\s*~/.test(before);
  const isCondLine = /^\[se\s/i.test(before) || /\|\s*se\s/i.test(before);
  if (!isAssignLine && !isCondLine) return null;
  const re = /(?:^\s*~\s*|\|\s*~\s*|;\s*|^\[se\s+|\|\s*se\s+|\s(?:e|ou)\s+|\(\s*|n[aã]o\s*\(\s*)/gi;
  let last = -1;
  let len = 0;
  for (const m of before.matchAll(re)) {
    last = m.index!;
    len = m[0].length;
  }
  if (last < 0) return null;
  const lastAssign = Math.max(before.lastIndexOf('~'), before.lastIndexOf(';'));
  const lastCond = Math.max(before.search(/\|\s*se\s|^\[se\s/i), -1);
  const kind: 'cond' | 'assign' = lastAssign > lastCond && isAssignLine ? 'assign' : isCondLine && lastCond >= lastAssign ? 'cond' : 'assign';
  return { start: last + len, kind, text: before.slice(last + len) };
}

const OP_LABEL: Record<string, string> = { has: 'tem', '!has': 'não tem' };

function valueSuggestions(p: Project, type: VarType | undefined, varId: string | undefined): Suggestion[] {
  if (type === 'boolean') return [word('verdadeiro'), word('falso')];
  if (type === 'list' && varId) return listItems(p, varId).map((i) => ({ label: i, insert: quote(i) }));
  return [];
}

/** Sugestões para o cursor em `cursor` dentro de `text`. */
export function completeAt(p: Project, text: string, cursor: number): Completion | null {
  const ls = text.lastIndexOf('\n', cursor - 1) + 1;
  const before = text.slice(ls, cursor);
  const done = (frag: string, items: Suggestion[], expecting = true): Completion | null => {
    const r = rank(frag, items);
    return r.length ? { from: cursor - frag.length, to: cursor, items: r, expecting } : null;
  };

  const img = p.assets.filter((a) => a.kind === 'image');
  const aud = p.assets.filter((a) => a.kind === 'audio');
  let m: RegExpExecArray | null;

  // Cena depois de "->" ou de [ir
  if ((m = /->\s*([^|\]]*)$/.exec(before)) || (m = /^\[ir\s+([^|\]]*)$/i.exec(before))) return done(m[1]!, named(p.scenes));

  // Comando: "[" + início da palavra
  if ((m = /^\[([^\s\]|]*)$/.exec(before))) {
    return done(m[1]!, KEYWORDS.map((k) => ({ label: `[${k}]`.replace(']', ''), insert: k === 'fim' ? 'fim]' : k + ' ' })), false);
  }
  if ((m = /^\[fundo\s+([^|\]]*)$/i.exec(before))) return done(m[1]!, named(img));
  if ((m = /^\[fundo[^|]*\|\s*(\S*)$/i.exec(before))) return done(m[1]!, BG_TRANSITIONS.map(word));
  if ((m = /^\[(?:mostrar|ocultar|express[aã]o)\s+([^,|\]]*)$/i.exec(before))) return done(m[1]!, named(p.characters));
  if ((m = /^\[(?:mostrar|express[aã]o)\s+([^,|\]]+),\s*([^|\]]*)$/i.exec(before))) {
    const ch = p.characters.find((c) => fold(c.name.trim()) === fold(m![1]!.trim().replace(/^"|"$/g, '')) || '#' + c.id === m![1]!.trim());
    return ch ? done(m[2]!, ch.sprites.filter((s) => s.expression).map((s) => word(s.expression))) : null;
  }
  if ((m = /^\[(?:m[uú]sica|ambiente|efeito)\s+([^|\]]*)$/i.exec(before))) return done(m[1]!, named(aud));
  if ((m = /^\[parar\s+(\S*)$/i.exec(before))) return done(m[1]!, [word('música'), word('ambiente')]);
  if ((m = /^\[cortina\s+(\S*)$/i.exec(before))) return done(m[1]!, CURTAINS.map(word));

  // Fala com expressão: "Ana (sor"
  if ((m = /^([^:()[\]~?|]+?)\s*\(([^()]*)$/.exec(before))) {
    const ch = p.characters.find((c) => fold(c.name.trim()) === fold(m![1]!.trim()));
    return ch ? done(m[2]!, ch.sprites.filter((s) => s.expression).map((s) => word(s.expression)), false) : null;
  }

  // Condições e alterações: variável, operação e valor
  const cl = clause(before);
  if (cl) {
    const t = cl.text;
    const abs = (frag: string) => frag;
    if ((m = /^([^\s"]*)$/.exec(t))) return done(abs(m[1]!), p.variables.map((v) => word(v.name)));
    if ((m = /^(\S+)\s+(\S*)$/.exec(t))) {
      const v = p.variables.find((x) => fold(x.name) === fold(m![1]!));
      if (!v) return null;
      const ops = cl.kind === 'assign'
        ? setOpsFor(v.type).map((o) => word(o.op === 'toggle' ? 'alterna' : o.op))
        : CMP_BY_TYPE[v.type].map((o) => word(OP_LABEL[o] ?? o));
      return done(m[2]!, ops);
    }
    if ((m = /^(\S+)\s+(\S+(?:\s+n[aã]o)?)\s+([^;|\])"]*)$/.exec(t)) || (m = /^(\S+)\s+(não tem|nao tem)\s+([^;|\])"]*)$/i.exec(t))) {
      const v = p.variables.find((x) => fold(x.name) === fold(m![1]!));
      return v ? done(m[3]!, valueSuggestions(p, v.type, v.id)) : null;
    }
    return null;
  }

  // Começo de linha: personagens (vira "Ana: ")
  if ((m = /^([^:()[\]~?|]*)$/.exec(before))) {
    const frag = m[1]!.replace(/^\s+/, '');
    return done(frag, p.characters.filter((c) => c.name.trim()).map((c) => ({ label: c.name, insert: `${c.name}: ` })), false);
  }
  return null;
}
