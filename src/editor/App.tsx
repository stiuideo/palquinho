import { useEffect } from 'react';
import { MapBoard } from './map/MapBoard';
import { saveProject } from './actions';
import { drafts } from './scene/scriptSession';

const hasDrafts = () => drafts.size > 0;
import { ScenePanel } from './ScenePanel';
import { SideNav } from './SideNav';
import { editor, useEditor } from './store';
import { TopBar } from './TopBar';
import { Playtest } from './play/Playtest';
import { FocusMode } from './scene/FocusMode';
import { CastTab } from './cast/CastTab';
import { VariablesTab } from './variables/VariablesTab';
import { FeedbackHost } from './ui/feedback';
import { WobbleFilter } from './ui/WobbleFilter';
import { Welcome } from './Welcome';

export function App() {
  const hasProject = useEditor((s) => s.project !== null);
  const dirty = useEditor((s) => s.dirty);
  const tab = useEditor((s) => s.tab);
  const focus = useEditor((s) => s.focus);
  const playing = useEditor((s) => s.play !== null);

  // Ctrl+S salva.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void saveProject();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // O navegador avisa ao fechar a aba com alterações não salvas.
  useEffect(() => {
    const onLeave = (e: BeforeUnloadEvent) => {
      if (editor.get().dirty || hasDrafts()) e.preventDefault();
    };
    window.addEventListener('beforeunload', onLeave);
    return () => window.removeEventListener('beforeunload', onLeave);
  }, []);

  return (
    <>
      <WobbleFilter />
      {playing && <Playtest />}
      {hasProject ? (
        <div className="editor">
          <TopBar />
          <div className="editor-body">
            <SideNav />
            {/* O mapa fica montado (só escondido) para manter zoom e posição ao trocar de aba. */}
            <div className={tab === 'mapa' && !focus ? 'tabpage' : 'tabpage tabpage-off'}>
              <MapBoard />
              <ScenePanel />
            </div>
            {tab === 'mapa' && focus && <FocusMode />}
            {tab === 'elenco' && <CastTab />}
            {tab === 'variaveis' && <VariablesTab />}
          </div>
        </div>
      ) : (
        <Welcome />
      )}
      <FeedbackHost />
    </>
  );
}
