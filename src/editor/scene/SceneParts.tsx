import { deleteScene, sceneLinks } from '../../shared/scenes';
import type { Scene } from '../../shared/types';
import { CommandList } from '../commands/CommandList';
import { editor, useEditor } from '../store';
import { ask, notify } from '../ui/feedback';
import { ScriptEditor } from './ScriptEditor';
import { drafts, errorLines, flushScript } from './scriptSession';

/** Chave Blocos | Roteiro e o conteúdo do modo escolhido. */
export function SceneBody({ scene }: { scene: Scene }) {
  const mode = useEditor((s) => s.sceneMode);
  const toBlocks = async () => {
    if (mode === 'blocos') return;
    const r = flushScript();
    if (!r.ok) {
      const lines = errorLines(r.errors);
      const a = await ask({
        title: 'O roteiro tem erros',
        message: `Há erro na linha ${lines}. Se for para Blocos mesmo assim, essas linhas são descartadas e o que elas tinham sai da cena.`,
        buttons: [{ label: 'Voltar ao roteiro', value: 'stay' }, { label: 'Ir para Blocos mesmo assim', value: 'go', color: 'var(--coral)' }],
      });
      if (a !== 'go') return;
      flushScript(true);
      drafts.delete(scene.id);
    }
    editor.setSceneMode('blocos');
  };
  return (
    <>
      <div className="seg" role="group" aria-label="Modo de edição">
        <button aria-pressed={mode === 'blocos'} onClick={toBlocks}>Blocos</button>
        <button aria-pressed={mode === 'roteiro'} onClick={() => editor.setSceneMode('roteiro')}>Roteiro</button>
      </div>
      {mode === 'blocos' ? <CommandList scene={scene} /> : <ScriptEditor key={scene.id} scene={scene} />}
    </>
  );
}

/** "Esta cena leva a …" */
export function Exits({ scene }: { scene: Scene }) {
  const project = useEditor((s) => s.project)!;
  const nameOf = (sid: string) => project.scenes.find((s) => s.id === sid)?.name || 'sem nome';
  const outs = sceneLinks(project).filter((l) => l.from === scene.id);
  return (
    <div>
      <span className="lab">Esta cena leva a</span>
      <div className="row" style={{ gap: 6 }}>
        {outs.map((l, i) => (
          <span key={i} className="chip" style={{ ['--bg' as string]: 'var(--papel)' }}>{l.label} → {nameOf(l.to)}</span>
        ))}
        {outs.length === 0 && <span className="hint">Nenhuma ainda. No mapa, arraste o círculo → de uma cena até outra, ou use um comando “Ir para”.</span>}
      </div>
    </div>
  );
}

export function DeleteScene({ scene }: { scene: Scene }) {
  const isStart = useEditor((s) => s.project!.start === scene.id);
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
    <div className="panel-foot">
      <button className="b" style={{ ['--bg' as string]: 'var(--coral)' }} disabled={isStart} onClick={onDelete}>Excluir cena</button>
      {isStart && <span className="hint" style={{ fontSize: 12 }}>A cena inicial não pode ser excluída.</span>}
    </div>
  );
}
