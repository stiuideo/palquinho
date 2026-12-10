import React from 'react';
import type { Assign, CmpOp, Cond, SetOp, Value, VarType, Variable } from '../shared/types';

export type Opt = { value: string; label: string };

export function Sel(props: { value: string; onChange: (v: string) => void; options: Opt[]; placeholder?: string; title?: string }) {
  return (
    <select className="in" title={props.title} value={props.value} onChange={(e) => props.onChange(e.target.value)}>
      {props.placeholder !== undefined && <option value="">{props.placeholder}</option>}
      {props.options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}

export function Num(props: { value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; title?: string }) {
  return (
    <input
      className="in num" type="number" title={props.title} value={Number.isFinite(props.value) ? props.value : 0}
      step={props.step ?? 1} min={props.min} max={props.max}
      onChange={(e) => props.onChange(e.target.value === '' ? 0 : Number(e.target.value))}
    />
  );
}

export function Field(props: { label: string; children: React.ReactNode; grow?: boolean }) {
  return (
    <label className={'field' + (props.grow ? ' grow' : '')}>
      <span className="lab">{props.label}</span>
      {props.children}
    </label>
  );
}

export const defaultFor = (t: VarType): Value => (t === 'number' ? 0 : t === 'boolean' ? true : t === 'list' ? [] : '');

/** Campo de valor conforme o tipo da variável. `item` = um único item de lista. */
export function ValueInput(props: { type: VarType | 'item'; value: Value | undefined; onChange: (v: Value) => void }) {
  const { type, value } = props;
  if (type === 'number') return <Num value={Number(value ?? 0)} onChange={props.onChange} />;
  if (type === 'boolean')
    return (
      <Sel value={String(value ?? true)} onChange={(v) => props.onChange(v === 'true')}
        options={[{ value: 'true', label: 'verdadeiro' }, { value: 'false', label: 'falso' }]} />
    );
  if (type === 'list')
    return (
      <input className="in" placeholder="item1, item2" value={Array.isArray(value) ? value.join(', ') : ''}
        onChange={(e) => props.onChange(e.target.value.split(',').map((s) => s.trim()).filter(Boolean))} />
    );
  return <input className="in" value={String(value ?? '')} onChange={(e) => props.onChange(e.target.value)} />;
}

const CMP_BY_TYPE: Record<VarType, CmpOp[]> = {
  number: ['==', '!=', '>', '>=', '<', '<='],
  boolean: ['==', '!='],
  text: ['==', '!='],
  list: ['has', '!has'],
};
const CMP_LABEL: Record<CmpOp, string> = {
  '==': 'é igual a', '!=': 'é diferente de', '>': 'maior que', '>=': 'maior ou igual', '<': 'menor que', '<=': 'menor ou igual',
  has: 'contém', '!has': 'não contém',
};
const SET_BY_TYPE: Record<VarType, SetOp[]> = {
  number: ['=', '+=', '-='], boolean: ['=', 'toggle'], text: ['='], list: ['push', 'remove'],
};
const SET_LABEL: Record<SetOp, string> = {
  '=': 'definir como', '+=': 'somar', '-=': 'subtrair', toggle: 'inverter', push: 'adicionar item', remove: 'remover item',
};

const varOpts = (vars: Variable[]): Opt[] => vars.map((v) => ({ value: v.name, label: v.name }));
const typeOf = (vars: Variable[], name: string): VarType => vars.find((v) => v.name === name)?.type ?? 'number';

type Leaf = { var: string; op: CmpOp; value: Value };
const isLeaf = (c: Cond): c is Leaf => 'var' in c;

/** Editor de condição simples: várias cláusulas ligadas por E (todas) ou OU (qualquer). */
export function CondEditor(props: { cond: Cond | undefined; onChange: (c: Cond | undefined) => void; vars: Variable[]; required?: boolean }) {
  const { cond, vars } = props;
  const mode: 'all' | 'any' = cond && 'any' in cond ? 'any' : 'all';
  const raw: Cond[] = !cond ? [] : 'all' in cond ? cond.all : 'any' in cond ? cond.any : [cond];
  const items = raw.filter(isLeaf);
  const advanced = raw.length !== items.length;
  const emit = (list: Leaf[], m: 'all' | 'any') => {
    if (list.length === 0) return props.onChange(props.required ? { all: [] } : undefined);
    props.onChange(m === 'any' ? { any: list } : { all: list });
  };
  if (advanced) return <div className="hint">Condição avançada (aninhada): edite o project.json para alterá-la.</div>;
  if (vars.length === 0) return <div className="hint">Crie variáveis na aba “Variáveis” para usar condições.</div>;
  const add = () => {
    const v = vars[0];
    emit([...items, { var: v.name, op: CMP_BY_TYPE[v.type][0], value: defaultFor(v.type === 'list' ? 'text' : v.type) }], mode);
  };
  const upd = (i: number, patch: Partial<Leaf>) => emit(items.map((it, k) => (k === i ? { ...it, ...patch } : it)), mode);
  return (
    <div className="stack">
      {items.length > 1 && (
        <Sel value={mode} onChange={(m) => emit(items, m as 'all' | 'any')}
          options={[{ value: 'all', label: 'Todas as condições (E)' }, { value: 'any', label: 'Qualquer condição (OU)' }]} />
      )}
      {items.map((it, i) => {
        const t = typeOf(vars, it.var);
        return (
          <div className="row wrap" key={i}>
            <Sel value={it.var} onChange={(v) => { const nt = typeOf(vars, v); upd(i, { var: v, op: CMP_BY_TYPE[nt][0], value: defaultFor(nt === 'list' ? 'text' : nt) }); }} options={varOpts(vars)} />
            <Sel value={it.op} onChange={(o) => upd(i, { op: o as CmpOp })} options={CMP_BY_TYPE[t].map((o) => ({ value: o, label: CMP_LABEL[o] }))} />
            <ValueInput type={t === 'list' ? 'item' : t} value={it.value} onChange={(v) => upd(i, { value: v })} />
            <button className="mini" title="Remover condição" onClick={() => emit(items.filter((_, k) => k !== i), mode)}>✕</button>
          </div>
        );
      })}
      <button className="mini wide" onClick={add}>+ condição</button>
    </div>
  );
}

/** Editor de uma atribuição: variável, operação e valor. */
export function AssignEditor(props: { a: Assign; onChange: (a: Assign) => void; vars: Variable[]; onRemove?: () => void }) {
  const { a, vars } = props;
  if (vars.length === 0) return <div className="hint">Crie variáveis na aba “Variáveis”.</div>;
  const t = typeOf(vars, a.var);
  const needsValue = a.op !== 'toggle';
  return (
    <div className="row wrap">
      <Sel value={a.var} onChange={(v) => { const nt = typeOf(vars, v); props.onChange({ var: v, op: SET_BY_TYPE[nt][0], value: defaultFor(nt === 'list' ? 'text' : nt) }); }} options={varOpts(vars)} />
      <Sel value={a.op} onChange={(o) => props.onChange({ ...a, op: o as SetOp })} options={SET_BY_TYPE[t].map((o) => ({ value: o, label: SET_LABEL[o] }))} />
      {needsValue && <ValueInput type={t === 'list' ? 'item' : t} value={a.value} onChange={(v) => props.onChange({ ...a, value: v })} />}
      {props.onRemove && <button className="mini" title="Remover" onClick={props.onRemove}>✕</button>}
    </div>
  );
}
