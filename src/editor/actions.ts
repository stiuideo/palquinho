// Ações de arquivo do editor: novo, abrir, salvar e fechar.

import { createBlankProject } from '../shared/util';
import { createProjectFolder, describeError, openProjectFolder } from './folder';
import { editor } from './store';
import { ask, notify } from './ui/feedback';

let busy = false;
async function run(fn: () => Promise<void>) {
  if (busy) return;
  busy = true;
  try {
    await fn();
  } catch (e) {
    notify(describeError(e), true);
  } finally {
    busy = false;
  }
}

export const newProject = () =>
  run(async () => {
    const r = await createProjectFolder((name) => createBlankProject(name));
    if (r) editor.open(r.project, r.folder);
  });

export const openProject = () =>
  run(async () => {
    const r = await openProjectFolder();
    if (r) editor.open(r.project, r.folder);
  });

export const saveProject = () =>
  run(async () => {
    const { project, folder } = editor.get();
    if (!project || !folder) return;
    await folder.save(project);
    editor.markSaved(project);
    notify('Projeto salvo.');
  });

/** Fecha o projeto; se houver alterações não salvas, pergunta antes. */
export async function closeProject() {
  if (editor.get().dirty) {
    const r = await ask({
      title: 'Salvar as alterações?',
      message: 'O projeto tem alterações que ainda não foram salvas.',
      buttons: [
        { label: 'Cancelar', value: 'cancel' },
        { label: 'Descartar', value: 'discard', color: 'var(--coral)' },
        { label: 'Salvar', value: 'save', color: 'var(--salvia)' },
      ],
    });
    if (r === null || r === 'cancel') return;
    if (r === 'save') {
      await saveProject();
      if (editor.get().dirty) return; // salvar falhou: não fecha
    }
  }
  editor.close();
}
