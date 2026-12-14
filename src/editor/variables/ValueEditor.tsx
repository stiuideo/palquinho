import { useState } from 'react';
import type { Value, VarType } from '../../shared/types';

/** Edita o valor inicial conforme o tipo da variável. */
export function ValueEditor({ type, value, onChange }: { type: VarType; value: Value; onChange: (v: Value) => void }) {
  if (type === 'number') {
    return (
      <input className="in" type="number" aria-label="Valor inicial" style={{ maxWidth: 260 }}
        value={typeof value === 'number' ? value : 0}
        onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))} />
    );
  }
  if (type === 'boolean') {
    return (
      <select className="in" aria-label="Valor inicial" style={{ maxWidth: 260 }} value={value === true ? 'v' : 'f'}
        onChange={(e) => onChange(e.target.value === 'v')}>
        <option value="f">falso</option>
        <option value="v">verdadeiro</option>
      </select>
    );
  }
  if (type === 'text') {
    return <input className="in" aria-label="Valor inicial" style={{ maxWidth: 260 }} value={typeof value === 'string' ? value : ''}
      onChange={(e) => onChange(e.target.value)} />;
  }
  return <ListEditor items={Array.isArray(value) ? value : []} onChange={onChange} />;
}

function ListEditor({ items, onChange }: { items: string[]; onChange: (v: string[]) => void }) {
  const [novo, setNovo] = useState('');
  const add = () => {
    const t = novo.trim();
    if (t && !items.includes(t)) onChange([...items, t]);
    setNovo('');
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div className="row" style={{ gap: 8 }}>
        {items.map((it) => (
          <span key={it} className="chip" style={{ ['--bg' as string]: 'var(--mostarda)', fontSize: 13 }}>
            {it}{' '}
            <button className="mini" aria-label={`Remover ${it}`} style={{ padding: '0 4px' }}
              onClick={() => onChange(items.filter((x) => x !== it))}>✕</button>
          </span>
        ))}
        {items.length === 0 && <span className="hint">Lista vazia no começo do jogo.</span>}
      </div>
      <div className="row" style={{ gap: 8 }}>
        <input className="in" data-native-undo aria-label="Novo item" placeholder="novo item" style={{ maxWidth: 200 }} value={novo}
          onChange={(e) => setNovo(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <button className="mini" onClick={add}>+ item</button>
      </div>
    </div>
  );
}
