import { useState } from 'react';
import {
  addCommand, COMMAND_KINDS, commandProblem, commandSummary, deleteCommand, duplicateCommand, kindOf, moveCommand, sceneProblemCount, updateCommand,
} from '../../shared/commands';
import type { CommandType, Scene } from '../../shared/types';
import { editor, useEditor } from '../store';
import { ask } from '../ui/feedback';
import { CommandForm } from './CommandForm';

const GROUPS = ['Texto', 'Palco', 'Áudio', 'Lógica', 'Efeitos', 'Fim'] as const;

/** Lista de comandos da cena, cada um num card com seu formulário. */
export function CommandList({ scene }: { scene: Scene }) {
  const project = useEditor((s) => s.project)!;
  const [type, setType] = useState<CommandType>('say');
  const pending = sceneProblemCount(project, scene.id);
  const at = useEditor((s) => s.previewAt);
  const collapsed = useEditor((s) => s.collapsed);
  const allIds = scene.commands.map((c) => c.id);
  const allCollapsed = allIds.length > 0 && allIds.every((id) => collapsed.has(id));
  const shown = at === null ? scene.commands.length - 1 : at;

  const onDelete = async (id: string, label: string) => {
    const r = await ask({
      title: `Excluir o comando “${label}”?`,
      message: 'Só este comando sai da cena.',
      buttons: [{ label: 'Cancelar', value: 'cancel' }, { label: 'Excluir', value: 'delete', color: 'var(--coral)' }],
    });
    if (r === 'delete') editor.edit((p) => deleteCommand(p, scene.id, id));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="row" style={{ gap: 8 }}>
        <span className="lab" style={{ margin: 0 }}>{scene.commands.length} {scene.commands.length === 1 ? 'comando' : 'comandos'}</span>
        {pending > 0 && <span className="chip" style={{ ['--bg' as string]: '#F4B8C0' }}>{pending} {pending === 1 ? 'pendência' : 'pendências'}</span>}
        <span style={{ flex: 1 }} />
        {scene.commands.length > 1 && (
          <button className="mini" onClick={() => editor.toggleCollapsed(allIds, !allCollapsed)}>{allCollapsed ? 'Expandir todos' : 'Recolher todos'}</button>
        )}
      </div>
      {scene.commands.length === 0 && <div className="panel-soon">Esta cena ainda não tem comandos. Escolha um tipo abaixo e clique em Adicionar.</div>}
      {scene.commands.map((c, i) => {
        const kind = kindOf(c.t);
        const problem = commandProblem(project, c);
        const closed = collapsed.has(c.id);
        return (
          <div key={c.id} className="pc cmd" data-cmd={c.t} data-current={i === shown} style={{ ['--bg' as string]: 'var(--marfim)' }}
            onClickCapture={() => editor.setPreviewAt(i === scene.commands.length - 1 ? null : i)}
            onFocusCapture={() => editor.setPreviewAt(i === scene.commands.length - 1 ? null : i)}>
            <div className="cmd-head">
              <button className="cmd-toggle" aria-expanded={!closed} aria-label={`${closed ? 'Expandir' : 'Recolher'} ${kind.label} ${i + 1}`}
                onClick={() => editor.toggleCollapsed([c.id])}>
                <span className="cmd-arrow" aria-hidden>{closed ? '▸' : '▾'}</span>
                <span className="chip" style={{ ['--bg' as string]: kind.color }}>{kind.label}</span>
                <span className="hint" style={{ fontSize: 12 }}>#{i + 1}</span>
                {closed && <span className="cmd-summary" data-testid="cmd-summary">{commandSummary(project, c)}</span>}
                {closed && problem && <span className="chip" style={{ ['--bg' as string]: '#F4B8C0' }}>pendência</span>}
              </button>
              <button className="mini" aria-label={`Mover ${kind.label} ${i + 1} para cima`} disabled={i === 0}
                onClick={() => editor.edit((p) => moveCommand(p, scene.id, c.id, -1))}>↑</button>
              <button className="mini" aria-label={`Mover ${kind.label} ${i + 1} para baixo`} disabled={i === scene.commands.length - 1}
                onClick={() => editor.edit((p) => moveCommand(p, scene.id, c.id, 1))}>↓</button>
              <button className="mini" aria-label={`Duplicar ${kind.label} ${i + 1}`}
                onClick={() => editor.edit((p) => duplicateCommand(p, scene.id, c.id).project)}>Duplicar</button>
              <button className="mini" aria-label={`Excluir ${kind.label} ${i + 1}`} onClick={() => onDelete(c.id, kind.label)}>Excluir</button>
            </div>
            {!closed && problem && <div className="cmd-warn" role="note">{problem}</div>}
            {!closed && (
              <div className="cmd-body">
                <CommandForm p={project} c={c} set={(patch) => editor.edit((p) => updateCommand(p, scene.id, c.id, patch))} />
              </div>
            )}
          </div>
        );
      })}
      <div className="cmd-add">
        <span className="lab" style={{ margin: 0 }}>Adicionar comando</span>
        <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
        <select className="in" aria-label="Tipo de comando" style={{ flex: 1 }} value={type} onChange={(e) => setType(e.target.value as CommandType)}>
          {GROUPS.map((g) => (
            <optgroup key={g} label={g}>
              {COMMAND_KINDS.filter((k) => k.group === g && k.editable).map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
            </optgroup>
          ))}
        </select>
        <button className="b" style={{ ['--bg' as string]: 'var(--mostarda)' }}
          onClick={() => editor.edit((p) => addCommand(p, scene.id, type).project)}>Adicionar</button>
        </div>
      </div>
    </div>
  );
}
