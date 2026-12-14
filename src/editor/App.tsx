import { useEffect } from 'react';
import { MapBoard } from './map/MapBoard';
import { hasUnsaved, newProject, openProject, redo, saveProject, saveProjectAs, undo } from './actions';
import { loadRecents } from './recents';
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

  useEffect(() => void loadRecents(), []);

  // Atalhos do menu Arquivo e do desfazer/refazer.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      const has = editor.get().project !== null;
      // Com uma janela aberta por cima (pergunta, playtest), os atalhos esperam.
      const modal = document.querySelector('[aria-modal="true"]') !== null;
      const act = (fn: () => unknown) => { e.preventDefault(); if (!modal) void fn(); };
      if (k === 's' && has) act(e.shiftKey ? saveProjectAs : saveProject);
      else if (k === 'o') act(openProject);
      else if (k === 'n') act(newProject); // no Chrome o navegador fica com este atalho; no Electron funciona
      else if ((k === 'z' || k === 'y') && has) {
        // Campos com desfazer próprio (como o roteiro) usam o do navegador.
        if ((e.target as HTMLElement | null)?.closest?.('[data-native-undo]')) return;
        act(k === 'y' || e.shiftKey ? redo : undo);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // O navegador avisa ao fechar a aba com alterações não salvas.
  useEffect(() => {
    const onLeave = (e: BeforeUnloadEvent) => {
      if (hasUnsaved()) e.preventDefault();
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
