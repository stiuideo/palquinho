// No app de desktop (Electron), o editor não tem o seletor de pastas do Chrome.
// Aqui criamos pastas e arquivos "de mentirinha" com o mesmo jeitão da API do navegador
// (File System Access), mas que pedem tudo ao processo principal. Assim o resto do editor
// funciona igual no navegador e no desktop.

import { mimeOf } from '../../shared/exporter';

interface DesktopApi {
  pickFolder(title: string): Promise<{ path: string; name: string } | null>;
  reopenFolder(path: string): Promise<{ path: string; name: string } | null>;
  list(root: string, parts: string[]): Promise<{ name: string; kind: 'file' | 'directory' }[]>;
  read(root: string, parts: string[]): Promise<Uint8Array>;
  write(root: string, parts: string[], data: Uint8Array): Promise<void>;
  mkdir(root: string, parts: string[], create: boolean): Promise<void>;
  saveDialog(suggested: string, filters: { name: string; extensions: string[] }[]): Promise<{ id: string; name: string } | null>;
  writeSaved(id: string, data: Uint8Array): Promise<void>;
  onCloseRequested(fn: () => void): void;
  closeNow(): Promise<void>;
}
declare global {
  interface Window { palquinhoDesktop?: DesktopApi }
}

export const desktop = (): DesktopApi | null => window.palquinhoDesktop ?? null;

const notFound = (name: string) => new DOMException(`"${name}" não foi encontrado.`, 'NotFoundError');
const abort = () => new DOMException('Cancelado.', 'AbortError');

async function bytes(chunks: unknown[]): Promise<Uint8Array> {
  const blob = new Blob(chunks.map((c) => (typeof c === 'string' || c instanceof Blob ? c : (c as BlobPart))));
  return new Uint8Array(await blob.arrayBuffer());
}
function writable(save: (data: Uint8Array) => Promise<void>) {
  const chunks: unknown[] = [];
  return {
    write: async (d: unknown) => { chunks.push(d); },
    close: async () => save(await bytes(chunks)),
  };
}

class DeskFile {
  readonly kind = 'file';
  constructor(private api: DesktopApi, readonly root: string, readonly parts: string[], readonly name: string) {}
  async getFile() {
    return new File([(await this.api.read(this.root, this.parts)) as BlobPart], this.name, { type: mimeOf(this.name) });
  }
  async createWritable() {
    return writable((d) => this.api.write(this.root, this.parts, d));
  }
}

export class DeskDir {
  readonly kind = 'directory';
  constructor(private api: DesktopApi, readonly root: string, readonly parts: string[], readonly name: string) {}
  /** Caminho completo (para os projetos recentes). */
  get path() {
    return [this.root, ...this.parts].join('\\');
  }
  async getDirectoryHandle(name: string, o?: { create?: boolean }) {
    const parts = [...this.parts, name];
    try {
      await this.api.mkdir(this.root, parts, !!o?.create);
    } catch {
      throw notFound(name);
    }
    return new DeskDir(this.api, this.root, parts, name);
  }
  async getFileHandle(name: string, o?: { create?: boolean }) {
    if (!o?.create) {
      const items = await this.api.list(this.root, this.parts);
      if (!items.some((i) => i.name === name && i.kind === 'file')) throw notFound(name);
    }
    return new DeskFile(this.api, this.root, [...this.parts, name], name);
  }
  async *entries(): AsyncGenerator<[string, DeskDir | DeskFile]> {
    for (const i of await this.api.list(this.root, this.parts)) {
      const parts = [...this.parts, i.name];
      yield [i.name, i.kind === 'directory' ? new DeskDir(this.api, this.root, parts, i.name) : new DeskFile(this.api, this.root, parts, i.name)];
    }
  }
  async *keys(): AsyncGenerator<string> {
    for await (const [k] of this.entries()) yield k;
  }
  async isSameEntry(other: unknown) {
    return other instanceof DeskDir && other.path.toLowerCase() === this.path.toLowerCase();
  }
}
const asHandle = (d: DeskDir) => d as unknown as FileSystemDirectoryHandle;

/** Pasta de um projeto recente (só se ela ainda existe e já foi escolhida antes). */
export async function reopenDesktopFolder(path: string): Promise<FileSystemDirectoryHandle | null> {
  const api = desktop();
  const r = api ? await api.reopenFolder(path) : null;
  return r && api ? asHandle(new DeskDir(api, r.path, [], r.name)) : null;
}
export const desktopPathOf = (h: FileSystemDirectoryHandle) => (h instanceof DeskDir ? h.path : null);

/** Liga as trocas no app de desktop. No navegador não faz nada. */
export function installDesktop(onCloseRequested: () => void) {
  const api = desktop();
  if (!api) return;
  document.documentElement.dataset.desktop = 'true';
  const w = window as unknown as Record<string, unknown>;
  w.showDirectoryPicker = async (o?: { id?: string }) => {
    const r = await api.pickFolder(o?.id === 'palquinho-export' ? 'Pasta para o jogo exportado' : 'Pasta do projeto');
    if (!r) throw abort();
    return asHandle(new DeskDir(api, r.path, [], r.name));
  };
  w.showSaveFilePicker = async (o: { suggestedName: string; types?: { description: string; accept: Record<string, string[]> }[] }) => {
    const filters = (o.types ?? []).map((t) => ({ name: t.description, extensions: Object.values(t.accept).flat().map((e) => e.replace(/^\./, '')) }));
    const r = await api.saveDialog(o.suggestedName, filters);
    if (!r) throw abort();
    return { kind: 'file', name: r.name, createWritable: async () => writable((d) => api.writeSaved(r.id, d)) };
  };
  api.onCloseRequested(onCloseRequested);
}
export const closeDesktopWindow = () => void desktop()?.closeNow();
