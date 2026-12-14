import { startPlay } from './actions';
import { updateScene } from '../shared/scenes';
import { Exits, DeleteScene, SceneBody } from './scene/SceneParts';
import { StagePreview } from './scene/StagePreview';
import { editor, useEditor } from './store';

/** Painel da cena selecionada: nome, prévia do palco, comandos, saídas e excluir. */
export function ScenePanel() {
  const project = useEditor((s) => s.project)!;
  const id = useEditor((s) => s.selectedScene);
  const scene = project.scenes.find((s) => s.id === id);
  const focus = useEditor((s) => s.focus);
  // No modo foco a cena é editada só lá (o painel do mapa fica de fora).
  if (focus) return null;

  if (!scene) {
    return (
      <aside className="panel">
        <p className="hint">Selecione uma cena no mapa para ver e editar.</p>
      </aside>
    );
  }

  return (
    <aside className="panel">
      <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
        <input className="scene-title" aria-label="Nome da cena" value={scene.name}
          onChange={(e) => editor.edit((p) => updateScene(p, scene.id, { name: e.target.value }))} />
        <button className="mini" style={{ flex: 'none' }} onClick={() => startPlay(scene.id)}>▶ Jogar daqui</button>
        <button className="mini" style={{ flex: 'none' }} onClick={() => editor.setFocus(true)}>Modo foco</button>
      </div>
      <StagePreview scene={scene} />
      <SceneBody scene={scene} />
      <Exits scene={scene} />
      <DeleteScene scene={scene} />
    </aside>
  );
}
