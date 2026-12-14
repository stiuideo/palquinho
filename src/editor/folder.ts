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
  /** Nomes dos arquivos em media/. */
  listMedia(): Promise<string[]>;
  /** A pasta em si (guardada nos projetos recentes). */
  handle: FileSystemDirectoryHandle;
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

async function entries(dir: FileSystemDirectoryHandle): Promise<[string, FileSystemHandle][]> {
  const out: [string, FileSystemHandle][] = [];
  for await (const e of (dir as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }).entries()) out.push(e);
  return out;
}
const hasEntry = async (dir: FileSystemDirectoryHandle, name: string) => (await entries(dir)).some(([k]) => k === name);

function handleFolder(dir: FileSystemDirectoryHandle): ProjectFolder {
  return {
    name: dir.name,
    handle: dir,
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
    async listMedia() {
      const media = await dir.getDirectoryHandle(MEDIA_DIR, { create: true });
      return (await entries(media)).filter(([, h]) => h.kind === 'file').map(([k]) => k);
    },
  };
}

/** Pede uma pasta para um projeto novo (sem project.json dentro). */
async function pickNewFolder(): Promise<ProjectFolder | null> {
  const dir = await pickFolder();
  if (!dir) return null;
  if (await hasEntry(dir, PROJECT_FILE)) {
    throw new FolderError(`A pasta "${dir.name}" já tem um projeto. Use Abrir, ou escolha uma pasta vazia.`);
  }
  await dir.getDirectoryHandle(MEDIA_DIR, { create: true });
  return handleFolder(dir);
}

/** Salvar como: copia toda a mídia para uma pasta nova e grava o projeto lá, com o nome da pasta. */
export async function saveProjectAs(from: ProjectFolder, project: Project): Promise<{ folder: ProjectFolder; project: Project } | null> {
  const folder = await pickNewFolder();
  if (!folder) return null;
  for (const file of await from.listMedia()) await folder.writeMedia(file, await from.readMedia(file));
  const copy = { ...project, name: folder.name };
  await folder.save(copy);
  return { folder, project: copy };
}

/** Cria um projeto numa pasta escolhida pelo usuário. O projeto recebe o nome da pasta. */
export async function createProjectFolder(
  make: (folderName: string) => Project,
): Promise<{ folder: ProjectFolder; project: Project } | null> {
  const folder = await pickNewFolder();
  if (!folder) return null;
  const project = make(folder.name);
  await folder.save(project);
  return { folder, project };
}

/** Abre o projeto de uma pasta escolhida pelo usuário. */
export async function openProjectFolder(): Promise<{ folder: ProjectFolder; project: Project } | null> {
  const dir = await pickFolder();
  return dir ? openFolderHandle(dir) : null;
}

/** Abre o projeto de uma pasta já conhecida (projetos recentes). */
export async function openFolderHandle(dir: FileSystemDirectoryHandle): Promise<{ folder: ProjectFolder; project: Project }> {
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
