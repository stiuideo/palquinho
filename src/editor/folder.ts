// Pasta do projeto no computador: project.json + subpasta media/.
// No navegador usa a "File System Access API" (Chrome e Edge), que deixa
// escolher uma pasta de verdade. Quando o Electron chegar, só este arquivo muda.

import { parseProject, ProjectFileError, serializeProject } from '../shared/project-file';
import type { Project } from '../shared/types';

export const PROJECT_FILE = 'project.json';
export const MEDIA_DIR = 'media';

declare global {
  interface Window {
    showDirectoryPicker?: (opts?: { id?: string; mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
  }
}

export class FolderError extends Error {
  override name = 'FolderError';
}

export interface ProjectFolder {
  /** Nome da pasta escolhida (para mostrar na tela). */
  name: string;
  save(p: Project): Promise<void>;
  /** Copia um arquivo para media/ com o nome dado (que já deve ser único). */
  writeMedia(fileName: string, data: Blob): Promise<void>;
  /** Lê um arquivo de media/. */
  readMedia(fileName: string): Promise<Blob>;
}

export const folderSupported = () => typeof window.showDirectoryPicker === 'function';

/** Pede ao usuário uma pasta. Devolve null se ele cancelar. */
async function pickFolder(): Promise<FileSystemDirectoryHandle | null> {
  if (!window.showDirectoryPicker) {
    throw new FolderError('Este navegador não consegue gravar em pastas. Use o Google Chrome ou o Microsoft Edge.');
  }
  try {
    return await window.showDirectoryPicker({ id: 'palquinho', mode: 'readwrite' });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return null;
    throw e;
  }
}

async function hasEntry(dir: FileSystemDirectoryHandle, name: string): Promise<boolean> {
  for await (const key of (dir as unknown as { keys(): AsyncIterable<string> }).keys()) if (key === name) return true;
  return false;
}

function handleFolder(dir: FileSystemDirectoryHandle): ProjectFolder {
  return {
    name: dir.name,
    async save(p) {
      const text = serializeProject(p);
      const file = await dir.getFileHandle(PROJECT_FILE, { create: true });
      // O navegador grava num arquivo temporário e só troca no close():
      // se algo falhar no meio, o project.json antigo continua inteiro.
      const w = await file.createWritable();
      await w.write(text);
      await w.close();
    },
    async writeMedia(fileName, data) {
      const media = await dir.getDirectoryHandle(MEDIA_DIR, { create: true });
      const w = await (await media.getFileHandle(fileName, { create: true })).createWritable();
      await w.write(data);
      await w.close();
    },
    async readMedia(fileName) {
      const media = await dir.getDirectoryHandle(MEDIA_DIR);
      return (await media.getFileHandle(fileName)).getFile();
    },
  };
}

/** Cria um projeto numa pasta escolhida pelo usuário. O projeto recebe o nome da pasta. */
export async function createProjectFolder(
  make: (folderName: string) => Project,
): Promise<{ folder: ProjectFolder; project: Project } | null> {
  const dir = await pickFolder();
  if (!dir) return null;
  if (await hasEntry(dir, PROJECT_FILE)) {
    throw new FolderError(`A pasta "${dir.name}" já tem um projeto. Use Abrir, ou escolha uma pasta vazia.`);
  }
  await dir.getDirectoryHandle(MEDIA_DIR, { create: true });
  const folder = handleFolder(dir);
  const project = make(dir.name);
  await folder.save(project);
  return { folder, project };
}

/** Abre o projeto de uma pasta escolhida pelo usuário. */
export async function openProjectFolder(): Promise<{ folder: ProjectFolder; project: Project } | null> {
  const dir = await pickFolder();
  if (!dir) return null;
  let text: string;
  try {
    text = await (await (await dir.getFileHandle(PROJECT_FILE)).getFile()).text();
  } catch {
    throw new FolderError(`A pasta "${dir.name}" não tem um ${PROJECT_FILE}. Escolha a pasta de um projeto do Palquinho.`);
  }
  const project = parseProject(text); // lança ProjectFileError com a explicação
  await dir.getDirectoryHandle(MEDIA_DIR, { create: true });
  return { folder: handleFolder(dir), project };
}

/** Mensagem amigável para qualquer erro de abrir/salvar. */
export function describeError(e: unknown): string {
  if (e instanceof FolderError || e instanceof ProjectFileError) return e.message;
  if (e instanceof DOMException && e.name === 'NotAllowedError') {
    return 'O navegador não deu permissão para usar essa pasta. Tente de novo e permita o acesso.';
  }
  return 'Algo deu errado: ' + (e instanceof Error ? e.message : String(e));
}
