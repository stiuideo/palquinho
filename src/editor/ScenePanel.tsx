import { deleteScene, sceneLinks, updateScene } from '../shared/scenes';
import { editor, useEditor } from './store';
import { ask, notify } from './ui/feedback';

/** Painel da cena selecionada: nome, para onde ela leva e excluir. Os comandos chegam na fatia 3. */
export function ScenePanel() {
  const project = useEditor((s) => s.project)!;
  const id = useEditor((s) => s.selectedScene);
  const scene = project.scenes.find((s) => s.id === id);

  if (!scene) {
    return (
      <aside className="panel">
        <p className="hint">Selecione uma cena no mapa para ver e editar.</p>
      </aside>
    );
  }

  const isStart = scene.id === project.start;
  const nameOf = (sid: string) => project.scenes.find((s) => s.id === sid)?.name || 'sem nome';
  const outs = sceneLinks(project).filter((l) => l.from === scene.id);

  const onDelete = async () => {
    const r = await ask({
      title: `Excluir cena “${scene.name}”?`,
      message: 'Os comandos dela e as ligações com outras cenas saem. As demais cenas não mudam.',
      buttons: [{ label: 'Cancelar', value: 'cancel' }, { label: 'Excluir', value: 'delete', color: 'var(--coral)' }],
    });
    if (r !== 'delete') return;
    editor.edit((p) => deleteScene(p, scene.id));
    editor.select(null);
    notify('Cena excluída.');
  };

  return (
    <aside className="panel">
      <input className="scene-title" aria-label="Nome da cena" value={scene.name}
        onChange={(e) => editor.edit((p) => updateScene(p, scene.id, { name: e.target.value }))} />

      <div className="panel-soon">Os comandos da cena (blocos e roteiro) chegam na próxima fatia.</div>

      <div>
        <span className="lab">Esta cena leva a</span>
        <div className="row" style={{ gap: 6 }}>
          {outs.map((l, i) => (
            <span key={i} className="chip" style={{ ['--bg' as string]: 'var(--papel)' }}>{l.label} → {nameOf(l.to)}</span>
          ))}
          {outs.length === 0 && (
            <span className="hint">Nenhuma ainda. Em breve: arraste o círculo → de uma cena até outra, ou use “Ir para” nos comandos.</span>
          )}
        </div>
      </div>

      <div className="panel-foot">
        <button className="b" style={{ ['--bg' as string]: 'var(--coral)' }} disabled={isStart} onClick={onDelete}>Excluir cena</button>
        {isStart && <span className="hint" style={{ fontSize: 12 }}>A cena inicial não pode ser excluída.</span>}
      </div>
    </aside>
  );
}
