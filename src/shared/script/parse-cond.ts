// Lê condições e alterações do roteiro: "afinidade >= 2 e (ajudou == falso ou inventario tem chave)".

import { CMP_BY_TYPE, setOpsFor } from '../conditions';
import type { Assign, CmpOp, Cond, Project, SetOp, Value, VarType } from '../types';
import { fold, readNum, splitTop, unquote } from './text';

export class ScriptError extends Error {}

/** Converte o texto de um valor conforme o tipo da variável (sem tipo: adivinha). */
export function readValue(raw: string, type: VarType | undefined): Value {
  const t = raw.trim();
  const quoted = t.startsWith('"') && t.endsWith('"') && t.length >= 2;
  if (type === 'number' || (!type && !quoted && readNum(t) !== null)) {
    const n = readNum(t);
    if (n === null) throw new ScriptError(`“${t}” não é um número.`);
    return n;
  }
  if (type === 'boolean' || (!type && /^(verdadeiro|falso)$/i.test(t))) {
    if (/^verdadeiro$/i.test(t)) return true;
    if (/^falso$/i.test(t)) return false;
    throw new ScriptError(`Use verdadeiro ou falso (não “${t}”).`);
  }
  const v = unquote(t);
  if (type === 'list' && !v) throw new ScriptError('Falta o item da lista.');
  return v;
}

type Tok = { k: 'word' | 'str' | 'op' | '(' | ')'; v: string };

function lex(s: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i]!;
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '(' || ch === ')') { out.push({ k: ch, v: ch }); i++; continue; }
    if (ch === '"') {
      let j = i + 1;
      let v = '';
      while (j < s.length && s[j] !== '"') { if (s[j] === '\\' && j + 1 < s.length) j++; v += s[j]; j++; }
      if (j >= s.length) throw new ScriptError('Aspas sem fechar.');
      out.push({ k: 'str', v: '"' + v.replace(/(["\\])/g, '\\$1') + '"' });
      i = j + 1;
      continue;
    }
    const op = /^(==|!=|>=|<=|>|<|=)/.exec(s.slice(i));
    if (op) { out.push({ k: 'op', v: op[1]! }); i += op[1]!.length; continue; }
    const w = /^[^\s()"=!<>]+/.exec(s.slice(i))!;
    out.push({ k: 'word', v: w[0] });
    i += w[0].length;
  }
  return out;
}

/** Lê uma condição completa. "?" sozinho = condição vazia (a preencher). */
export function parseCond(p: Project, s: string): Cond {
  const toks = lex(s);
  let i = 0;
  const peek = () => toks[i];
  const isWord = (w: string) => peek()?.k === 'word' && fold(peek()!.v) === w;

  const or = (): Cond => {
    const items = [and()];
    while (isWord('ou')) { i++; items.push(and()); }
    return items.length === 1 ? items[0]! : { any: items };
  };
  const and = (): Cond => {
    const items = [unary()];
    while (isWord('e')) { i++; items.push(unary()); }
    return items.length === 1 ? items[0]! : { all: items };
  };
  const group = (): Cond => {
    if (peek()?.k !== '(') throw new ScriptError('Esperava “(”.');
    i++;
    const inner = peek()?.k === 'word' && peek()!.v === '?' && toks[i + 1]?.k === ')' ? (i++, { all: [] }) : or();
    if (peek()?.k !== ')') throw new ScriptError('Falta fechar o parêntese “)”.');
    i++;
    return inner;
  };
  const unary = (): Cond => {
    if (isWord('nao') && toks[i + 1]?.k === '(') { i++; const g = group(); return { not: 'var' in g ? { all: [g] } : g }; }
    if (peek()?.k === '(') return group();
    return cmp();
  };
  const cmp = (): Cond => {
    const v = peek();
    if (!v || v.k !== 'word') throw new ScriptError('Esperava o nome de uma variável.');
    i++;
    const variable = v.v === '?' ? undefined : p.variables.find((x) => fold(x.name) === fold(v.v));
    if (!variable && v.v !== '?') throw new ScriptError(`Não existe a variável “${v.v}”.`);
    let op: CmpOp;
    const o = peek();
    if (o?.k === 'op' && o.v !== '=') { op = o.v as CmpOp; i++; }
    else if (isWord('tem')) { op = 'has'; i++; }
    else if (isWord('nao') && toks[i + 1]?.k === 'word' && fold(toks[i + 1]!.v) === 'tem') { op = '!has'; i += 2; }
    else throw new ScriptError(`Falta a comparação depois de “${v.v}” (==, !=, >, >=, <, <=, tem, não tem).`);
    if (variable && !CMP_BY_TYPE[variable.type].includes(op)) {
      throw new ScriptError(`“${variable.name}” não aceita essa comparação; use ${CMP_BY_TYPE[variable.type].join(', ').replace('!has', 'não tem').replace('has', 'tem')}.`);
    }
    const val = peek();
    if (!val || (val.k !== 'word' && val.k !== 'str')) throw new ScriptError(`Falta o valor depois de “${v.v} ${o?.v ?? ''}”.`);
    i++;
    return { var: variable?.id ?? '', op, value: readValue(val.v, variable?.type) };
  };

  if (toks.length === 1 && toks[0]!.v === '?') return { all: [] };
  if (!toks.length) throw new ScriptError('Falta a condição.');
  const c = or();
  if (i < toks.length) throw new ScriptError(`Não entendi “${toks[i]!.v}” na condição (junte regras com e / ou).`);
  return 'var' in c ? { all: [c] } : c;
}

const SET_OPS: Record<string, SetOp> = { '=': '=', '+=': '+=', '-=': '-=' };

/** "afinidade += 1", "ajudou alterna", "? = 0". */
export function parseAssign(p: Project, s: string): Assign {
  const m = /^\s*([\p{L}\p{N}_?]+)\s*(\+=|-=|=|alterna\b)\s*(.*)$/u.exec(s);
  if (!m) {
    if (s.trim() === '?') return { var: '', op: '=', value: 0 };
    throw new ScriptError('Escreva assim: variável = valor, variável += valor, variável -= valor ou variável alterna.');
  }
  const [, name, rawOp, rest] = m as unknown as [string, string, string, string];
  const v = name === '?' ? undefined : p.variables.find((x) => fold(x.name) === fold(name));
  if (!v && name !== '?') throw new ScriptError(`Não existe a variável “${name}”.`);
  const op: SetOp = rawOp === 'alterna' ? 'toggle' : SET_OPS[rawOp]!;
  if (v && !setOpsFor(v.type).some((x) => x.op === op)) {
    const ok = setOpsFor(v.type).map((x) => (x.op === 'toggle' ? 'alterna' : x.op)).join(', ');
    throw new ScriptError(`“${v.name}” aceita: ${ok}.`);
  }
  if (op === 'toggle') {
    if (rest.trim()) throw new ScriptError('“alterna” não leva valor.');
    return { var: v?.id ?? '', op };
  }
  if (!rest.trim()) throw new ScriptError(`Falta o valor depois de “${name} ${rawOp}”.`);
  return { var: v?.id ?? '', op, value: readValue(rest, v?.type) };
}

/** "a = 1; b += 2" */
export const parseAssigns = (p: Project, s: string) => splitTop(s, ';').filter((x) => x.trim()).map((x) => parseAssign(p, x));
