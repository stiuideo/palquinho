import { useEffect } from 'react';
import { startPlay } from '../actions';
import { updateScene } from '../../shared/scenes';
import { editor, useEditor } from '../store';
import { DeleteScene, Exits, SceneBody } from './SceneParts';
import { StagePreview } from './StagePreview';

/** Modo foco: o mapa some e a cena ocupa a tela — comandos à esquerda, prévia e saídas à direita. */
export function FocusMode() {
  const project = useEditor((s) => s.project)!;
  const id = useEditor((s) => s.selectedScene);
  const scene = project.scenes.find((s) => s.id === id);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && !document.querySelector('[role="alertdialog"]') && editor.setFocus(false);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, []);
  useEffect(() => {
    if (!scene) editor.setFocus(false);
  }, [scene]);
  if (!scene) return null;

  return (
    <section className="focus" aria-label="Modo foco">
      <div className="focus-left">
        <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
          <button className="b" style={{ ['--bg' as string]: 'var(--mostarda)' }} onClick={() => editor.setFocus(false)}>← Sair do foco</button>
          <input className="scene-title" aria-label="Nome da cena" value={scene.name}
            onChange={(e) => editor.edit((p) => updateScene(p, scene.id, { name: e.target.value }))} />
          <button className="mini" style={{ flex: 'none' }} onClick={() => startPlay(scene.id)}>▶ Jogar daqui</button>
        </div>
        <SceneBody scene={scene} />
      </div>
      <div className="focus-right">
        <StagePreview scene={scene} />
        <Exits scene={scene} />
        <DeleteScene scene={scene} />
      </div>
    </section>
  );
}
