// Operações puras sobre as variáveis do projeto.

import type { Assign, Command, Cond, Project, Value, VarType, Variable } from './types';
import { uid } from './util';

export const VAR_TYPES: { id: VarType; label: string; color: string }[] = [
  { id: 'number', label: 'número', color: '#E5876A' },
  { id: 'boolean', label: 'verdadeiro/falso', color: '#8DB596' },
  { id: 'text', label: 'texto', color: '#E59AA4' },
  { id: 'list', label: 'lista', color: '#A99BC9' },
];

export const typeInfo = (t: VarType) => VAR_TYPES.find((x) => x.id === t)!;

export function defaultValue(t: VarType): Value {
  return t === 'number' ? 0 : t === 'boolean' ? false : t === 'text' ? '' : [];
}

/** Palavras que o roteiro usa e que, por isso, não servem de nome. */
const RESERVED = new Set(['verdadeiro', 'falso', 'tem', 'e', 'ou', 'não', 'nao', 'se', 'senão', 'senao']);
const NAME_RE = /^[\p{L}_][\p{L}\p{N}_]*$/u;

/** Mensagem do problema com o nome, ou null se estiver ok. */
export function variableNameProblem(p: Project, name: string, exceptId?: string): string | null {
  if (!name) return 'Dê um nome à variável.';
  if (!NAME_RE.test(name)) return 'Use só letras, números e _ (sem espaços), sem começar com número.';
  if (RESERVED.has(name.toLowerCase())) return `“${name}” é uma palavra reservada do roteiro.`;
  const low = name.toLowerCase();
  if (p.variables.some((v) => v.id !== exceptId && v.name.toLowerCase() === low)) return 'Já existe uma variável com esse nome.';
  return null;
}

export function addVariable(p: Project): { project: Project; id: string } {
  let k = 1;
  while (p.variables.some((v) => v.name === `variavel_${k}`)) k++;
  const v: Variable = { id: uid('v_'), name: `variavel_${k}`, type: 'number', initial: 0 };
  return { project: { ...p, variables: [...p.variables, v] }, id: v.id };
}

function condUses(c: Cond, id: string): boolean {
  if ('all' in c) return c.all.some((x) => condUses(x, id));
  if ('any' in c) return c.any.some((x) => condUses(x, id));
  if ('not' in c) return condUses(c.not, id);
  return c.var === id;
}

/** Ids das cenas que usam a variável (em condições ou alterações), na ordem do projeto. */
export function variableUsage(p: Project, id: string): string[] {
  const asg = (a?: Assign[]) => !!a?.some((x) => x.var === id);
  return p.scenes
    .filter((s) =>
      s.commands.some((c) => {
        if (c.t === 'set') return c.assign.var === id;
        if (c.t === 'if') return condUses(c.cond, id);
        if (c.t === 'choice') return c.options.some((o) => (o.if ? condUses(o.if, id) : false) || asg(o.set));
        return false;
      }),
    )
    .map((s) => s.id);
}

export type VariablePatch = Partial<Pick<Variable, 'name' | 'initial'>> & { type?: VarType };

/** Muda nome, valor inicial ou tipo. Nome inválido ou tipo de variável em uso: devolve o mesmo projeto. */
export function updateVariable(p: Project, id: string, patch: VariablePatch): Project {
  const cur = p.variables.find((v) => v.id === id);
  if (!cur) return p;
  let next: Variable = { ...cur };
  if (patch.name !== undefined) {
    if (variableNameProblem(p, patch.name, id)) return p;
    next.name = patch.name;
  }
  if (patch.type !== undefined && patch.type !== cur.type) {
    if (variableUsage(p, id).length > 0) return p;
    next = { ...next, type: patch.type, initial: defaultValue(patch.type) };
  }
  if (patch.initial !== undefined) next.initial = patch.initial;
  return { ...p, variables: p.variables.map((v) => (v.id === id ? next : v)) };
}

/** Tira de uma condição as regras que usam a variável; null se nada sobrar. */
function pruneCond(c: Cond, id: string): Cond | null {
  if ('all' in c || 'any' in c) {
    const key = 'all' in c ? 'all' : 'any';
    const items = ('all' in c ? c.all : c.any).map((x) => pruneCond(x, id)).filter((x): x is Cond => x !== null);
    return items.length ? ({ [key]: items } as Cond) : null;
  }
  if ('not' in c) {
    const inner = pruneCond(c.not, id);
    return inner ? { not: inner } : null;
  }
  return c.var === id ? null : c;
}

/**
 * Exclui a variável e limpa onde ela era usada: comandos "definir" dela saem, opções de escolha
 * perdem a condição/alteração, e um "se" que ficar sem nenhuma regra sai da cena.
 */
export function deleteVariable(p: Project, id: string): Project {
  if (!p.variables.some((v) => v.id === id)) return p;
  const scenes = p.scenes.map((s) => ({
    ...s,
    commands: s.commands.flatMap((c): Command[] => {
      if (c.t === 'set') return c.assign.var === id ? [] : [c];
      if (c.t === 'if') {
        const cond = pruneCond(c.cond, id);
        return cond ? [{ ...c, cond }] : [];
      }
      if (c.t === 'choice') {
        const options = c.options.map((o) => {
          const { if: oc, set, ...rest } = o;
          const cond = oc ? pruneCond(oc, id) : null;
          const sets = set?.filter((a) => a.var !== id);
          return { ...rest, ...(cond ? { if: cond } : {}), ...(sets?.length ? { set: sets } : {}) };
        });
        return [{ ...c, options }];
      }
      return [c];
    }),
  }));
  return { ...p, scenes, variables: p.variables.filter((v) => v.id !== id) };
}

/**
 * Itens que a lista já tem: os do valor inicial mais todos os que o projeto já usa em
 * alterações ("adiciona/remove") e condições ("tem") dessa variável.
 */
export function listItems(p: Project, id: string): string[] {
  const v = p.variables.find((x) => x.id === id);
  const out: string[] = Array.isArray(v?.initial) ? [...v.initial] : [];
  const add = (x: unknown) => {
    if (typeof x === 'string' && x.trim() && !out.includes(x)) out.push(x);
  };
  const cond = (c: Cond): void => {
    if ('all' in c) c.all.forEach(cond);
    else if ('any' in c) c.any.forEach(cond);
    else if ('not' in c) cond(c.not);
    else if (c.var === id) add(c.value);
  };
  const asg = (a?: Assign[]) => a?.forEach((x) => x.var === id && add(x.value));
  for (const s of p.scenes) {
    for (const c of s.commands) {
      if (c.t === 'set') asg([c.assign]);
      else if (c.t === 'if') cond(c.cond);
      else if (c.t === 'choice') c.options.forEach((o) => { if (o.if) cond(o.if); asg(o.set); });
    }
  }
  return out;
}
