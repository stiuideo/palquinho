// Condições ("só aparece se…") e alterações de variáveis: criação, texto em português e conversão
// entre a árvore guardada no projeto e a forma plana que o editor mostra.

import type { Assign, CmpOp, Cond, Project, SetOp, Value, VarType, Variable } from './types';
import { defaultValue } from './variables';

export const CMP_LABELS: Record<CmpOp, string> = {
  '==': 'é igual a', '!=': 'é diferente de', '>': 'maior que', '>=': 'maior ou igual a', '<': 'menor que', '<=': 'menor ou igual a',
  has: 'tem', '!has': 'não tem',
};
export const CMP_BY_TYPE: Record<VarType, CmpOp[]> = {
  number: ['==', '!=', '>', '>=', '<', '<='],
  boolean: ['=='],
  text: ['==', '!='],
  list: ['has', '!has'],
};

export function setOpsFor(t: VarType): { op: SetOp; label: string }[] {
  switch (t) {
    case 'number': return [{ op: '=', label: 'recebe' }, { op: '+=', label: 'soma' }, { op: '-=', label: 'subtrai' }];
    case 'boolean': return [{ op: '=', label: 'recebe' }, { op: 'toggle', label: 'alterna (inverte)' }];
    case 'text': return [{ op: '=', label: 'recebe' }];
    case 'list': return [{ op: '+=', label: 'adiciona' }, { op: '-=', label: 'remove' }];
  }
}

/** Valor que a regra compara: lista compara com um item (texto). */
const ruleDefault = (t: VarType): Value => (t === 'list' ? '' : defaultValue(t));

export type Rule = { var: string; op: CmpOp; value: Value };

export function defaultRule(v: Variable | undefined): Rule {
  return v ? { var: v.id, op: CMP_BY_TYPE[v.type][0]!, value: ruleDefault(v.type) } : { var: '', op: '==', value: 0 };
}
/** Troca a variável da regra: operação e valor recomeçam do padrão do tipo novo (se o tipo mudou). */
export function retargetRule(r: Rule, from: Variable | undefined, to: Variable): Rule {
  return from?.type === to.type ? { ...r, var: to.id } : defaultRule(to);
}
export function defaultAssign(v: Variable | undefined): Assign {
  if (!v) return { var: '', op: '=', value: 0 };
  const op = setOpsFor(v.type)[0]!.op;
  return v.type === 'boolean' ? { var: v.id, op, value: true } : { var: v.id, op, value: v.type === 'list' ? '' : defaultValue(v.type) };
}
export function retargetAssign(a: Assign, from: Variable | undefined, to: Variable): Assign {
  return from?.type === to.type ? { ...a, var: to.id } : defaultAssign(to);
}

// ---------- forma plana do editor ----------

/** Um grupo: "todas" (e) ou "qualquer" (ou), opcionalmente invertido (não), com regras e subgrupos. */
export interface Group { mode: 'all' | 'any'; negate: boolean; items: (Rule | Group)[] }
export const isGroup = (x: Rule | Group): x is Group => 'items' in x;

export function toGroup(c: Cond): Group {
  if ('not' in c) {
    const inner = toGroup(c.not);
    return { ...inner, negate: !inner.negate };
  }
  if ('all' in c || 'any' in c) {
    const mode = 'all' in c ? 'all' : 'any';
    const list = 'all' in c ? c.all : c.any;
    return { mode, negate: false, items: list.map((x) => ('var' in x ? x : toGroup(x))) };
  }
  return { mode: 'all', negate: false, items: [c] };
}
export function fromGroup(g: Group): Cond {
  const list = g.items.map((x): Cond => (isGroup(x) ? fromGroup(x) : x));
  const base: Cond = g.mode === 'all' ? { all: list } : { any: list };
  return g.negate ? { not: base } : base;
}

/** Quantas regras (folhas) a condição tem. */
export function ruleCount(c: Cond): number {
  if ('all' in c) return c.all.reduce((n, x) => n + ruleCount(x), 0);
  if ('any' in c) return c.any.reduce((n, x) => n + ruleCount(x), 0);
  if ('not' in c) return ruleCount(c.not);
  return 1;
}
/** Todas as variáveis citadas existem? */
export function condVarsExist(p: Project, c: Cond): boolean {
  if ('all' in c) return c.all.every((x) => condVarsExist(p, x));
  if ('any' in c) return c.any.every((x) => condVarsExist(p, x));
  if ('not' in c) return condVarsExist(p, c.not);
  return p.variables.some((v) => v.id === c.var);
}

// ---------- texto em português ----------

const valueText = (v: Value): string => (typeof v === 'boolean' ? (v ? 'verdadeiro' : 'falso') : Array.isArray(v) ? v.join(', ') : typeof v === 'string' ? `“${v}”` : String(v));
const SYMBOL: Record<CmpOp, string> = { '==': '==', '!=': '!=', '>': '>', '>=': '>=', '<': '<', '<=': '<=', has: 'tem', '!has': 'não tem' };

export function describeCond(p: Project, c: Cond, top = true): string {
  const name = (id: string) => p.variables.find((v) => v.id === id)?.name ?? '(variável removida)';
  if ('not' in c) return `não (${describeCond(p, c.not, true)})`;
  if ('all' in c || 'any' in c) {
    const list = 'all' in c ? c.all : c.any;
    if (!list.length) return '(sem regras)';
    const text = list.map((x) => describeCond(p, x, false)).join('all' in c ? ' e ' : ' ou ');
    return top || list.length === 1 ? text : `(${text})`;
  }
  const raw = c.op === 'has' || c.op === '!has' ? String(c.value) : valueText(c.value);
  return `${name(c.var)} ${SYMBOL[c.op]} ${raw || '…'}`;
}

export function describeAssign(p: Project, a: Assign): string {
  const v = p.variables.find((x) => x.id === a.var);
  if (!v) return '(variável removida)';
  if (a.op === 'toggle') return `${v.name} alterna`;
  const word = v.type === 'list' ? (a.op === '+=' ? 'adiciona' : 'remove') : a.op === '=' ? '=' : a.op;
  return `${v.name} ${word} ${v.type === 'list' ? String(a.value ?? '') : valueText(a.value ?? '')}`;
}
