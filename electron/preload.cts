// Ponte estreita entre o editor e o processo principal: só estas funções, nada mais.
import { contextBridge, ipcRenderer } from 'electron';

const IPC = {
  pickFolder: 'pq:pick-folder', reopenFolder: 'pq:reopen-folder', saveDialog: 'pq:save-dialog', list: 'pq:list', read: 'pq:read',
  write: 'pq:write', mkdir: 'pq:mkdir', writeSaved: 'pq:write-saved', closeRequested: 'pq:close-requested', closeNow: 'pq:close-now',
} as const; // cópia de ipc.ts: o preload em modo seguro (sandbox) não pode importar outros arquivos

contextBridge.exposeInMainWorld('palquinhoDesktop', {
  pickFolder: (title: string) => ipcRenderer.invoke(IPC.pickFolder, title),
  reopenFolder: (path: string) => ipcRenderer.invoke(IPC.reopenFolder, path),
  list: (root: string, parts: string[]) => ipcRenderer.invoke(IPC.list, root, parts),
  read: (root: string, parts: string[]) => ipcRenderer.invoke(IPC.read, root, parts),
  write: (root: string, parts: string[], data: Uint8Array) => ipcRenderer.invoke(IPC.write, root, parts, data),
  mkdir: (root: string, parts: string[], create: boolean) => ipcRenderer.invoke(IPC.mkdir, root, parts, create),
  saveDialog: (suggested: string, filters: { name: string; extensions: string[] }[]) => ipcRenderer.invoke(IPC.saveDialog, suggested, filters),
  writeSaved: (id: string, data: Uint8Array) => ipcRenderer.invoke(IPC.writeSaved, id, data),
  onCloseRequested: (fn: () => void) => { ipcRenderer.on(IPC.closeRequested, () => fn()); },
  closeNow: () => ipcRenderer.invoke(IPC.closeNow),
});
