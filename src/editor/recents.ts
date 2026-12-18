// Projetos recentes: as últimas pastas abertas, guardadas no próprio navegador (IndexedDB).
// O navegador guarda a "chave" da pasta; ao reabrir pode pedir permissão de novo (um clique).
// No Electron isto vira uma lista de caminhos.

import { useSyncExternalStore } from 'react';
import { desktopPathOf, reopenDesktopFolder } from './host/desktop';

/** No navegador guardamos a "chave" da pasta (handle); no desktop, o caminho (desktopPath). */
export interface Recent { name: string; projectName: string; openedAt: number; handle?: FileSystemDirectoryHandle; desktopPath?: string }
export const RECENTS_LIMIT = 5;

const DB = 'palquinho';
const STORE = 'recentes';
const KEY = 'lista';

function db(): Promise<IDBDatabase> {
  return new Promise((ok, fail) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  });
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((ok, fail) => {
    const r = fn(d.transaction(STORE, mode).objectStore(STORE));
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  }).finally(() => d.close()) as Promise<T>;
}

let list: Recent[] = [];
const listeners = new Set<() => void>();
const publish = (l: Recent[]) => { list = l; listeners.forEach((f) => f()); };

let loading: Promise<void> | null = null;
/** Lê a lista guardada (uma vez só; quem muda a lista espera esta leitura terminar). */
export function loadRecents(): Promise<void> {
  loading ??= (async () => {
    try { publish(((await tx('readonly', (s) => s.get(KEY))) as Recent[] | undefined) ?? []); } catch { publish([]); }
  })();
  return loading;
}
async function store(l: Recent[]) {
  publish(l);
  try { await tx('readwrite', (s) => s.put(l, KEY)); } catch { /* sem IndexedDB: a lista só some ao recarregar */ }
}

/** Põe a pasta no topo da lista (sem repetir a mesma pasta). */
export async function rememberRecent(handle: FileSystemDirectoryHandle, projectName: string) {
  await loadRecents();
  const desktopPath = desktopPathOf(handle);
  const same = async (r: Recent) => desktopPath !== null
    ? r.desktopPath?.toLowerCase() === desktopPath.toLowerCase()
    : !!r.handle && (await r.handle.isSameEntry(handle).catch(() => false));
  const rest: Recent[] = [];
  for (const r of list) if (!(await same(r))) rest.push(r);
  const item: Recent = desktopPath !== null
    ? { name: handle.name, projectName, openedAt: Date.now(), desktopPath }
    : { name: handle.name, projectName, openedAt: Date.now(), handle };
  await store([item, ...rest].slice(0, RECENTS_LIMIT));
}

/** A pasta de um recente, ou null se ela não existe mais. */
export async function recentHandle(r: Recent): Promise<FileSystemDirectoryHandle | null> {
  if (r.desktopPath) return reopenDesktopFolder(r.desktopPath);
  return r.handle ?? null;
}
export const forgetRecent = async (r: Recent) => { await loadRecents(); await store(list.filter((x) => x !== r)); };

export const useRecents = () => useSyncExternalStore((f) => { listeners.add(f); return () => void listeners.delete(f); }, () => list);

/** Garante permissão de leitura e escrita na pasta (o Chrome pode perguntar). */
export async function ensurePermission(h: FileSystemDirectoryHandle): Promise<boolean> {
  const p = h as FileSystemDirectoryHandle & {
    queryPermission?: (o: { mode: string }) => Promise<PermissionState>;
    requestPermission?: (o: { mode: string }) => Promise<PermissionState>;
  };
  if (!p.queryPermission) return true;
  if ((await p.queryPermission({ mode: 'readwrite' })) === 'granted') return true;
  return (await p.requestPermission?.({ mode: 'readwrite' })) === 'granted';
}
