import { useEffect } from 'react';
import { MapBoard } from './map/MapBoard';
import { saveProject } from './actions';
import { ScenePanel } from './ScenePanel';
import { SideNav } from './SideNav';
import { useEditor } from './store';
import { TopBar } from './TopBar';
import { FeedbackHost } from './ui/feedback';
import { WobbleFilter } from './ui/WobbleFilter';
import { Welcome } from './Welcome';

export function App() {
  const hasProject = useEditor((s) => s.project !== null);
  const dirty = useEditor((s) => s.dirty);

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
    if (!dirty) return;
    const onLeave = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', onLeave);
    return () => window.removeEventListener('beforeunload', onLeave);
  }, [dirty]);

  return (
    <>
      <WobbleFilter />
      {hasProject ? (
        <div className="editor">
          <TopBar />
          <div className="editor-body">
            <SideNav />
            <MapBoard />
            <ScenePanel />
          </div>
        </div>
      ) : (
        <Welcome />
      )}
      <FeedbackHost />
    </>
  );
}
