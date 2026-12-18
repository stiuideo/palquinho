// Ações do editor: menu Arquivo (novo, abrir, recentes, salvar, salvar como, fechar),
// desfazer/refazer e playtest.

import { createBlankProject } from '../shared/util';
import { createProjectFolder, describeError, FolderError, openFolderHandle, openProjectFolder, saveProjectAs as copyToFolder, type ProjectFolder } from './folder';
import { closeDesktopWindow } from './host/desktop';
import { ensurePermission, forgetRecent, recentHandle, rememberRecent, type Recent } from './recents';
import { drafts, errorLines, flushScript } from './scene/scriptSession';
import { editor } from './store';
import { ask, notify } from './ui/feedback';
import type { Project } from '../shared/types';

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

function opened(r: { project: Project; folder: ProjectFolder } | null) {
  if (!r) return;
  drafts.clear();
  editor.open(r.project, r.folder);
  void rememberRecent(r.folder.handle, r.project.name);
}

export const hasUnsaved = () => editor.get().dirty || drafts.size > 0;

/** Antes de trocar ou fechar o projeto: se há alterações, pergunta. Devolve true para seguir. */
async function canLeave(): Promise<boolean> {
  if (!editor.get().project || !hasUnsaved()) return true;
  const r = await ask({
    title: 'Salvar as alterações?',
    message: 'O projeto tem alterações que ainda não foram salvas.',
    buttons: [
      { label: 'Cancelar', value: 'cancel' },
      { label: 'Não salvar', value: 'discard', color: 'var(--coral)' },
      { label: 'Salvar', value: 'save', color: 'var(--salvia)' },
    ],
  });
  if (r === null || r === 'cancel') return false;
  if (r === 'save') {
    await saveProject();
    return !editor.get().dirty; // salvar falhou: não segue
  }
  return true;
}

export const newProject = async () => {
  if (await canLeave()) await run(async () => opened(await createProjectFolder((name) => createBlankProject(name))));
};

export const openProject = async () => {
  if (await canLeave()) await run(async () => opened(await openProjectFolder()));
};

export const openRecent = async (r: Recent) => {
  if (!(await canLeave())) return;
  await run(async () => {
    const handle = await recentHandle(r);
    const gone = () => new FolderError(`A pasta "${r.name}" não foi encontrada (foi movida ou apagada). Ela saiu da lista de recentes.`);
    if (!handle) {
      await forgetRecent(r);
      throw gone();
    }
    if (!(await ensurePermission(handle))) throw new FolderError(`Sem permissão para usar a pasta "${r.name}". Tente de novo e permita o acesso.`);
    try {
      opened(await openFolderHandle(handle));
    } catch (e) {
      if (e instanceof DOMException && e.name === 'NotFoundError') {
        await forgetRecent(r);
        throw gone();
      }
      throw e;
    }
  });
};

/** Aplica o roteiro aberto; avisa se sobrou linha com erro. */
function flush(what: string) {
  const r = flushScript();
  if (!r.ok) notify(`O roteiro tem erro na linha ${errorLines(r.errors)}: ${what}`, true);
  return r.ok;
}

export const saveProject = () =>
  run(async () => {
    const { project, folder } = editor.get();
    if (!project || !folder) return;
    const ok = flush('essas linhas ainda não foram aplicadas nem salvas.');
    const toSave = editor.get().project!;
    await folder.save(toSave);
    editor.markSaved(toSave);
    if (ok) notify('Projeto salvo.');
  });

export const saveProjectAs = () =>
  run(async () => {
    const { project, folder } = editor.get();
    if (!project || !folder) return;
    flush('essas linhas não vão para a cópia.');
    const r = await copyToFolder(folder, editor.get().project!);
    if (!r) return;
    editor.moveTo(r.folder, r.project.name);
    void rememberRecent(r.folder.handle, r.project.name);
    notify(`Projeto salvo na pasta "${r.folder.name}". Agora você está trabalhando nela.`);
  });

export async function closeProject() {
  if (!(await canLeave())) return;
  drafts.clear();
  editor.close();
}

function step(dir: 'undo' | 'redo') {
  // O texto do roteiro vira blocos antes; com erro, não dá para desfazer sem perder o texto.
  if (!flush(`corrija antes de ${dir === 'undo' ? 'desfazer' : 'refazer'}.`)) return;
  if (dir === 'undo') editor.undo(); else editor.redo();
}
export const undo = () => step('undo');
export const redo = () => step('redo');

/** Abre o playtest a partir de uma cena (aplica antes o roteiro aberto). */
export function startPlay(from: string) {
  flush('o jogo roda sem essas linhas.');
  editor.setPlay({ from });
}

/** Desktop: a pessoa fechou a janela com alterações. Pergunta e, se for o caso, fecha. */
export async function confirmCloseWindow() {
  if (await canLeave()) closeDesktopWindow();
}
