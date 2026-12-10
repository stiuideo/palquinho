// TELA PROVISÓRIA da fatia 1: só para testar criar, abrir e salvar projetos.
// Ela some quando a interface de verdade (mapa, painel da cena) chegar.

import { useCallback, useEffect, useState } from 'react';
import type { Project } from '../shared/types';
import { createBlankProject, uid } from '../shared/util';
import {
  createProjectFolder, describeError, folderSupported, openProjectFolder, type ProjectFolder,
} from './folder';

interface Open {
  project: Project;
  folder: ProjectFolder;
  dirty: boolean;
}

export function TestScreen() {
  const [open, setOpen] = useState<Open | null>(null);
  const [newName, setNewName] = useState('Meu jogo');
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    try {
      await fn();
    } catch (e) {
      setMessage({ kind: 'error', text: describeError(e) });
    } finally {
      setBusy(false);
    }
  };

  const canLeave = () => !open?.dirty || window.confirm('Há alterações não salvas. Descartar e continuar?');

  const onNew = () => {
    if (!canLeave()) return;
    void run(async () => {
      const project = createBlankProject(newName.trim() || 'Sem nome');
      const folder = await createProjectFolder(project);
      if (folder) {
        setOpen({ project, folder, dirty: false });
        setMessage({ kind: 'ok', text: `Projeto criado na pasta "${folder.name}".` });
      }
    });
  };

  const onOpen = () => {
    if (!canLeave()) return;
    void run(async () => {
      const r = await openProjectFolder();
      if (r) {
        setOpen({ ...r, dirty: false });
        setMessage({ kind: 'ok', text: `Projeto aberto da pasta "${r.folder.name}".` });
      }
    });
  };

  const onSave = useCallback(() => {
    if (!open || busy) return;
    const { folder, project } = open;
    void run(async () => {
      await folder.save(project);
      setOpen((o) => (o && o.project === project ? { ...o, dirty: false } : o));
      setMessage({ kind: 'ok', text: 'Salvo.' });
    });
  }, [open, busy]);

  const edit = (fn: (p: Project) => Project) =>
    setOpen((o) => (o ? { ...o, project: fn(o.project), dirty: true } : o));

  const addScene = () =>
    edit((p) => {
      const n = p.scenes.length + 1;
      return { ...p, scenes: [...p.scenes, { id: uid('s_'), name: `Cena ${n}`, x: 80 + n * 40, y: 80 + n * 30, commands: [] }] };
    });

  const renameScene = (id: string, name: string) =>
    edit((p) => ({ ...p, scenes: p.scenes.map((s) => (s.id === id ? { ...s, name } : s)) }));

  // Ctrl+S salva.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        onSave();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onSave]);

  // Aviso do navegador ao fechar a aba com alterações não salvas.
  useEffect(() => {
    if (!open?.dirty) return;
    const onLeave = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', onLeave);
    return () => window.removeEventListener('beforeunload', onLeave);
  }, [open?.dirty]);

  return (
    <main className="t-wrap">
      <p className="t-tag">Tela provisória · fatia 1 (modelo de dados e salvar)</p>
      <h1>Palquinho</h1>

      {!folderSupported() && (
        <p className="t-msg t-error">Este navegador não grava em pastas. Abra no Google Chrome ou no Microsoft Edge.</p>
      )}
      {message && (
        <p className={`t-msg ${message.kind === 'error' ? 't-error' : 't-ok'}`} role={message.kind === 'error' ? 'alert' : 'status'}>
          {message.text}
        </p>
      )}

      {!open ? (
        <section className="t-card">
          <label>
            Nome do projeto novo
            <input value={newName} onChange={(e) => setNewName(e.target.value)} aria-label="Nome do projeto novo" />
          </label>
          <div className="t-row">
            <button onClick={onNew} disabled={busy}>Novo projeto…</button>
            <button onClick={onOpen} disabled={busy}>Abrir…</button>
          </div>
        </section>
      ) : (
        <section className="t-card">
          <div className="t-row t-between">
            <div>
              <h2 data-testid="project-name">{open.project.name}</h2>
              <small>Pasta: {open.folder.name}</small>
            </div>
            <span className={`t-state ${open.dirty ? 't-dirty' : ''}`} data-testid="save-state">
              {open.dirty ? 'Alterações não salvas' : 'Salvo'}
            </span>
          </div>
          <div className="t-row">
            <button onClick={addScene}>+ Cena</button>
            <button onClick={onSave} disabled={busy || !open.dirty}>Salvar (Ctrl+S)</button>
            <button onClick={() => canLeave() && (setOpen(null), setMessage(null))}>Fechar projeto</button>
          </div>
          <h3>Cenas ({open.project.scenes.length})</h3>
          <ul className="t-list">
            {open.project.scenes.map((s) => (
              <li key={s.id}>
                <input value={s.name} onChange={(e) => renameScene(s.id, e.target.value)} aria-label={`Nome da cena ${s.name}`} />
                {s.id === open.project.start && <em> início</em>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
