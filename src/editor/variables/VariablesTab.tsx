import { addVariable, deleteVariable, typeInfo, updateVariable, VAR_TYPES, variableNameProblem, variableUsage } from '../../shared/variables';
import type { Value, Variable } from '../../shared/types';
import { editor, useEditor } from '../store';
import { NameInput } from '../ui/NameInput';
import { ask, notify } from '../ui/feedback';
import { ValueEditor } from './ValueEditor';

const initialText = (v: Variable) =>
  v.type === 'boolean' ? (v.initial ? 'verdadeiro' : 'falso') : Array.isArray(v.initial) ? v.initial.join(', ') : String(v.initial);

export function VariablesTab() {
  const project = useEditor((s) => s.project)!;
  const selected = useEditor((s) => s.selectedVar);
  const cur = project.variables.find((v) => v.id === selected) ?? project.variables[0] ?? null;

  const create = () => {
    let id = '';
    editor.edit((p) => { const r = addVariable(p); id = r.id; return r.project; });
    editor.selectVar(id);
  };

  return (
    <section className="page" aria-label="Variáveis">
      <div className="page-list">
        <h2>Variáveis</h2>
        {project.variables.map((v) => (
          <button key={v.id} className="list-item" aria-pressed={v.id === cur?.id} onClick={() => editor.selectVar(v.id)}>
            <span className="chip" style={{ ['--bg' as string]: typeInfo(v.type).color }}>{typeInfo(v.type).label}</span>
            <b>{v.name}</b>
            <span className="hint" style={{ fontSize: 13 }}>{initialText(v)}</span>
          </button>
        ))}
        <button className="b" style={{ ['--bg' as string]: 'var(--coral)' }} onClick={create}>+ Variável</button>
        <div className="hint" style={{ fontSize: 13 }}>Itens de inventário são uma variável do tipo lista. O jogador não vê nenhuma delas.</div>
      </div>
      {cur ? <Form key={cur.id} v={cur} /> : (
        <div className="pc page-empty">
          <b style={{ font: "800 20px 'Bricolage Grotesque', sans-serif" }}>Nenhuma variável ainda</b>
          <p>Use variáveis para guardar afinidade, itens e escolhas, e liberar finais por combinação.</p>
          <button className="b" style={{ ['--bg' as string]: 'var(--coral)' }} onClick={create}>+ Criar a primeira variável</button>
        </div>
      )}
    </section>
  );
}

function Form({ v }: { v: Variable }) {
  const project = useEditor((s) => s.project)!;
  const usage = variableUsage(project, v.id);
  const inUse = usage.length > 0;
  const upd = (patch: Parameters<typeof updateVariable>[2]) => editor.edit((p) => updateVariable(p, v.id, patch));

  const onDelete = async () => {
    const r = await ask({
      title: `Excluir variável “${v.name}”?`,
      message: inUse
        ? 'As condições e alterações que usam esta variável perdem a referência: comandos “definir” dela saem, e um “se” que só dependia dela também sai.'
        : 'Ela não é usada em nenhuma cena.',
      buttons: [{ label: 'Cancelar', value: 'cancel' }, { label: 'Excluir', value: 'delete', color: 'var(--coral)' }],
    });
    if (r !== 'delete') return;
    editor.edit((p) => deleteVariable(p, v.id));
    editor.selectVar(null);
    notify('Variável excluída.');
  };

  return (
    <div className="pc page-form">
      <div className="row" style={{ alignItems: 'flex-start', gap: 16 }}>
        <div style={{ flex: 2, minWidth: 200 }}>
          <NameInput id="var-name" label="Nome" value={v.name} validate={(n) => variableNameProblem(project, n, v.id)}
            onCommit={(name) => upd({ name })} />
        </div>
        <div style={{ flex: 1, minWidth: 160 }}>
          <label className="lab" htmlFor="var-type">Tipo</label>
          <select id="var-type" className="in" value={v.type} disabled={inUse} onChange={(e) => upd({ type: e.target.value as Variable['type'] })}>
            {VAR_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
          {inUse && <div className="hint" style={{ fontSize: 12 }}>O tipo só muda enquanto a variável não é usada.</div>}
        </div>
      </div>
      <div>
        <span className="lab">Valor inicial</span>
        <ValueEditor type={v.type} value={v.initial} onChange={(initial: Value) => upd({ initial })} />
      </div>
      <div>
        <span className="lab">Usada em</span>
        <div className="row" style={{ gap: 8 }}>
          {usage.map((sid) => (
            <span key={sid} className="chip" style={{ ['--bg' as string]: 'var(--ciano)', fontSize: 13 }}>
              {project.scenes.find((s) => s.id === sid)?.name || 'sem nome'}
            </span>
          ))}
          {!inUse && <span className="hint">Nenhuma cena ainda.</span>}
        </div>
      </div>
      <div className="form-foot">
        <button className="b" style={{ ['--bg' as string]: 'var(--marfim)' }} onClick={onDelete}>Excluir variável</button>
      </div>
    </div>
  );
}
