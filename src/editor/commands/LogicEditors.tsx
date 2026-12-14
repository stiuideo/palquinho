import { useState } from 'react';
import { listItems } from '../../shared/variables';
import { CMP_BY_TYPE, CMP_LABELS, defaultAssign, defaultRule, fromGroup, isGroup, retargetAssign, retargetRule, setOpsFor, toGroup, type Group, type Rule } from '../../shared/conditions';
import type { Assign, CmpOp, Cond, Project, SetOp, Value, VarType, Variable } from '../../shared/types';

const sm = { padding: '4px 6px', fontSize: 13, width: 'auto', flex: '1 1 100px', minWidth: 0 } as const;

function VarSelect({ vars, value, label, onChange }: { vars: Variable[]; value: string; label: string; onChange: (v: Variable) => void }) {
  return (
    <select className="in" style={sm} aria-label={label} value={value} onChange={(e) => onChange(vars.find((v) => v.id === e.target.value)!)}>
      {!vars.some((v) => v.id === value) && <option value="">— variável —</option>}
      {vars.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
    </select>
  );
}

/** Item de lista: escolhe entre os itens já cadastrados ou digita um novo. */
function ItemPick({ p, varId, value, label, onChange }: { p: Project; varId: string; value: string; label: string; onChange: (v: string) => void }) {
  const items = listItems(p, varId);
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState('');
  const done = () => {
    const t = draft.trim();
    if (t) onChange(t);
    setTyping(false);
    setDraft('');
  };
  if (typing) {
    return <input className="in" data-native-undo style={sm} autoFocus aria-label={`Novo item (${label})`} placeholder="novo item" value={draft}
      onChange={(e) => setDraft(e.target.value)} onBlur={done} onKeyDown={(e) => e.key === 'Enter' && done()} />;
  }
  return (
    <select className="in" style={sm} aria-label={label} value={value} onChange={(e) => (e.target.value === '__novo' ? setTyping(true) : onChange(e.target.value))}>
      {!items.includes(value) && <option value="">— item —</option>}
      {value && !items.includes(value) && <option value={value}>{value}</option>}
      {items.map((it) => <option key={it} value={it}>{it}</option>)}
      <option value="__novo">Novo item…</option>
    </select>
  );
}

function ValueInput({ p, varId, type, value, label, onChange }: { p: Project; varId: string; type: VarType; value: Value | undefined; label: string; onChange: (v: Value) => void }) {
  if (type === 'list') return <ItemPick p={p} varId={varId} value={typeof value === 'string' ? value : ''} label={label} onChange={onChange} />;
  if (type === 'number') {
    return <input className="in" style={sm} type="number" aria-label={label} value={typeof value === 'number' ? value : 0}
      onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))} />;
  }
  if (type === 'boolean') {
    return (
      <select className="in" style={sm} aria-label={label} value={value === true ? 'v' : 'f'} onChange={(e) => onChange(e.target.value === 'v')}>
        <option value="v">verdadeiro</option><option value="f">falso</option>
      </select>
    );
  }
  return <input className="in" style={sm} aria-label={label} placeholder="texto" value={typeof value === 'string' ? value : ''}
    onChange={(e) => onChange(e.target.value)} />;
}

// ---------- condição ----------

export function CondEditor({ p, cond, onChange }: { p: Project; cond: Cond; onChange: (c: Cond) => void }) {
  const g = toGroup(cond);
  return <GroupEditor p={p} g={g} depth={0} onChange={(ng) => onChange(fromGroup(ng))} />;
}

function GroupEditor({ p, g, depth, onChange, onRemove }: { p: Project; g: Group; depth: number; onChange: (g: Group) => void; onRemove?: () => void }) {
  const setItems = (items: (Rule | Group)[]) => onChange({ ...g, items });
  const noVars = p.variables.length === 0;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: 8, border: '2px solid var(--tinta)', borderRadius: 6,
      background: depth ? 'var(--papel)' : 'var(--marfim)' }}>
      <div className="row" style={{ gap: 8 }}>
        <select className="in" style={sm} aria-label="Combinar regras" value={g.mode} onChange={(e) => onChange({ ...g, mode: e.target.value as 'all' | 'any' })}>
          <option value="all">todas as regras (e)</option>
          <option value="any">qualquer regra (ou)</option>
        </select>
        <label style={{ fontSize: 13, display: 'flex', gap: 4, alignItems: 'center' }}>
          <input type="checkbox" checked={g.negate} onChange={(e) => onChange({ ...g, negate: e.target.checked })} /> inverter (não)
        </label>
        {onRemove && <button className="mini" aria-label="Remover grupo" onClick={onRemove}>× grupo</button>}
      </div>
      {g.items.map((it, i) => isGroup(it) ? (
        <GroupEditor key={i} p={p} g={it} depth={depth + 1} onChange={(ng) => setItems(g.items.map((x, j) => (j === i ? ng : x)))}
          onRemove={() => setItems(g.items.filter((_, j) => j !== i))} />
      ) : (
        <RuleRow key={i} p={p} r={it} onChange={(nr) => setItems(g.items.map((x, j) => (j === i ? nr : x)))}
          onRemove={() => setItems(g.items.filter((_, j) => j !== i))} />
      ))}
      {g.items.length === 0 && <span className="hint" style={{ fontSize: 13 }}>{noVars ? 'Crie variáveis na aba Variáveis para usar condições.' : 'Sem regras ainda.'}</span>}
      <div className="row" style={{ gap: 6 }}>
        <button className="mini" disabled={noVars} onClick={() => setItems([...g.items, defaultRule(p.variables[0])])}>+ regra</button>
        {depth === 0 && <button className="mini" disabled={noVars} onClick={() => setItems([...g.items, { mode: 'all', negate: false, items: [defaultRule(p.variables[0])] }])}>+ grupo</button>}
      </div>
    </div>
  );
}

function RuleRow({ p, r, onChange, onRemove }: { p: Project; r: Rule; onChange: (r: Rule) => void; onRemove: () => void }) {
  const v = p.variables.find((x) => x.id === r.var);
  return (
    <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
      <VarSelect vars={p.variables} value={r.var} label="Variável da regra" onChange={(to) => onChange(retargetRule(r, v, to))} />
      {v && (
        <>
          <select className="in" style={sm} aria-label="Comparação" value={r.op} onChange={(e) => onChange({ ...r, op: e.target.value as CmpOp })}>
            {CMP_BY_TYPE[v.type].map((o) => <option key={o} value={o}>{CMP_LABELS[o]}</option>)}
          </select>
          <ValueInput p={p} varId={v.id} type={v.type} label="Valor da regra" value={r.value} onChange={(value) => onChange({ ...r, value })} />
        </>
      )}
      <button className="mini" aria-label="Remover regra" onClick={onRemove}>×</button>
    </div>
  );
}

// ---------- alterações ----------

export function AssignRow({ p, a, onChange, onRemove }: { p: Project; a: Assign; onChange: (a: Assign) => void; onRemove?: () => void }) {
  const v = p.variables.find((x) => x.id === a.var);
  return (
    <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
      <VarSelect vars={p.variables} value={a.var} label="Variável" onChange={(to) => onChange(retargetAssign(a, v, to))} />
      {v && (
        <>
          <select className="in" style={sm} aria-label="Operação" value={a.op} onChange={(e) => onChange({ ...a, op: e.target.value as SetOp })}>
            {setOpsFor(v.type).map((o) => <option key={o.op} value={o.op}>{o.label}</option>)}
          </select>
          {a.op !== 'toggle' && <ValueInput p={p} varId={v.id} type={v.type} label="Valor" value={a.value} onChange={(value) => onChange({ ...a, value })} />}
        </>
      )}
      {onRemove && <button className="mini" aria-label="Remover alteração" onClick={onRemove}>×</button>}
    </div>
  );
}

export const newAssign = (p: Project) => defaultAssign(p.variables[0]);
export const newCond = (p: Project): Cond => ({ all: [defaultRule(p.variables[0])] });
