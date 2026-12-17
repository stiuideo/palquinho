// Exportar o jogo: escreve numa pasta (formato pasta) ou num arquivo .html (formato único).

import { buildFolderExport, buildSingleHtml, buildZipExport, gameProject, type ExportInput } from '../../shared/exporter';
import type { Project } from '../../shared/types';
import { FolderError, type ProjectFolder } from '../folder';
import { playerCss, playerJs } from './bundle';

const input = (project: Project, folder: ProjectFolder): ExportInput => ({
  project, playerJs, playerCss,
  readMedia: async (file) => new Uint8Array(await (await folder.readMedia(file)).arrayBuffer()),
});

/** Tamanho aproximado de cada formato, em bytes. */
export async function estimateSizes(project: Project, folder: ProjectFolder) {
  let media = 0;
  for (const a of gameProject(project).assets) {
    try { media += (await folder.readMedia(a.file)).size; } catch { /* arquivo sumiu: o jogo mostra sem ele */ }
  }
  const base = playerJs.length + playerCss.length + JSON.stringify(project).length;
  return { folder: base + media, single: base + Math.ceil(media * 4 / 3) };
}

export const formatSize = (n: number) =>
  n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;

const safeName = (s: string) => s.replace(/[\\/:*?"<>|]+/g, '').trim() || 'jogo';

type Picker = (o?: object) => Promise<FileSystemDirectoryHandle>;
type SavePicker = (o?: object) => Promise<FileSystemFileHandle>;
const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';

/** Formato pasta. Devolve o nome da pasta, ou null se a pessoa desistiu. */
export async function exportToFolder(project: Project, folder: ProjectFolder, confirmNotEmpty: () => Promise<boolean>): Promise<string | null> {
  let dir: FileSystemDirectoryHandle;
  try {
    dir = await (window as unknown as { showDirectoryPicker: Picker }).showDirectoryPicker({ mode: 'readwrite', id: 'palquinho-export' });
  } catch (e) {
    if (isAbort(e)) return null;
    throw e;
  }
  const names: string[] = [];
  for await (const k of (dir as unknown as { keys(): AsyncIterable<string> }).keys()) names.push(k);
  if (names.includes('project.json')) throw new FolderError('Essa pasta é de um projeto do Palquinho. Escolha outra pasta para o jogo.');
  if (names.length > 0 && !(await confirmNotEmpty())) return null;
  const files = await buildFolderExport(input(project, folder));
  for (const f of files) {
    let d = dir;
    const parts = f.path.split('/');
    for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p, { create: true });
    const w = await (await d.getFileHandle(parts.at(-1)!, { create: true })).createWritable();
    await w.write(f.data as FileSystemWriteChunkType);
    await w.close();
  }
  return dir.name;
}

type FileKind = { ext: 'html' | 'zip'; mime: string; description: string };
const KINDS: Record<'single' | 'zip', FileKind> = {
  single: { ext: 'html', mime: 'text/html', description: 'Página HTML' },
  zip: { ext: 'zip', mime: 'application/zip', description: 'Arquivo .zip' },
};

/** Formatos de um arquivo só (HTML único ou .zip). Devolve o nome do arquivo, ou null se a pessoa desistiu. */
export async function exportToFile(kind: 'single' | 'zip', project: Project, folder: ProjectFolder): Promise<string | null> {
  const k = KINDS[kind];
  const name = `${safeName(project.name)}.${k.ext}`;
  const save = (window as unknown as { showSaveFilePicker?: SavePicker }).showSaveFilePicker;
  let file: FileSystemFileHandle | null = null;
  if (save) {
    try {
      file = await save({ suggestedName: name, id: 'palquinho-export', types: [{ description: k.description, accept: { [k.mime]: ['.' + k.ext] } }] });
    } catch (e) {
      if (isAbort(e)) return null;
      throw e;
    }
  }
  const data = kind === 'zip' ? await buildZipExport(input(project, folder)) : await buildSingleHtml(input(project, folder));
  if (!file) {
    // Navegador sem "salvar como": baixa o arquivo.
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data as BlobPart], { type: k.mime }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    return name;
  }
  const w = await file.createWritable();
  await w.write(data as FileSystemWriteChunkType);
  await w.close();
  return file.name;
}
