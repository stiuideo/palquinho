import { useEffect, useRef, useState } from 'react';
import { ExportDialog, prepareExport } from './export/ExportDialog';
import { closeProject, newProject, openProject, redo, saveProject, saveProjectAs, startPlay, undo } from './actions';
import { useEditor } from './store';

/** Barra superior: menu Arquivo, nome do projeto e estado de salvamento. */
export function TopBar() {
  const name = useEditor((s) => s.project?.name ?? '');
  const dirty = useEditor((s) => s.dirty);
  const start = useEditor((s) => s.project?.start ?? '');
  const canUndo = useEditor((s) => s.canUndo);
  const [exporting, setExporting] = useState(false);
  const canRedo = useEditor((s) => s.canRedo);
  const [menu, setMenu] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setMenu(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [menu]);

  const pick = (fn: () => unknown) => () => {
    setMenu(false);
    void fn();
  };

  return (
    <header className="topbar">
      <h1>Palquinho</h1>
      <div ref={box} style={{ position: 'relative' }}>
        <button className="mini" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)} style={{ fontSize: 14, padding: '5px 12px' }}>
          Arquivo ▾
        </button>
        {menu && (
          <div role="menu" className="menu">
            <button role="menuitem" onClick={pick(newProject)}><span>Novo projeto…</span><span className="keys">Ctrl+N</span></button>
            <button role="menuitem" onClick={pick(openProject)}><span>Abrir…</span><span className="keys">Ctrl+O</span></button>
            <button role="menuitem" onClick={pick(saveProject)} disabled={!dirty} className="sep"><span>Salvar</span><span className="keys">Ctrl+S</span></button>
            <button role="menuitem" onClick={pick(saveProjectAs)}><span>Salvar como…</span><span className="keys">Ctrl+Shift+S</span></button>
            <button role="menuitem" onClick={pick(closeProject)} className="sep"><span>Fechar projeto</span></button>
          </div>
        )}
      </div>
      <button className="mini" aria-label="Desfazer" title="Desfazer (Ctrl+Z)" disabled={!canUndo} onMouseDown={(e) => e.preventDefault()} onClick={undo}>↶ Desfazer</button>
      <button className="mini" aria-label="Refazer" title="Refazer (Ctrl+Y)" disabled={!canRedo} onMouseDown={(e) => e.preventDefault()} onClick={redo}>↷ Refazer</button>
      <button className="mini" style={{ fontSize: 14, padding: '5px 12px', ['--bg' as string]: 'var(--salvia)' }} onClick={() => startPlay(start)}>▶ Jogar</button>
      <button className="mini" style={{ fontSize: 14, padding: '5px 12px' }} onClick={() => void prepareExport().then((ok) => ok && setExporting(true))}>⇩ Exportar</button>
      {exporting && <ExportDialog onClose={() => setExporting(false)} />}
      <span style={{ fontWeight: 700 }} data-testid="project-name">{name}</span>
      <span className="chip" data-testid="save-state" style={{ fontSize: 12, ['--bg' as string]: dirty ? '#F2D88E' : '#DCEBDD' }}>
        {dirty ? '● alterações não salvas' : 'salvo'}
      </span>
    </header>
  );
}
