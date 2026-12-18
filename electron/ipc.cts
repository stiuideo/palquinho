// Nomes dos canais entre a janela (preload) e o processo principal. Um lugar só, para não errar.
export const IPC = {
  pickFolder: 'pq:pick-folder',
  reopenFolder: 'pq:reopen-folder',
  saveDialog: 'pq:save-dialog',
  list: 'pq:list',
  read: 'pq:read',
  write: 'pq:write',
  mkdir: 'pq:mkdir',
  writeSaved: 'pq:write-saved',
  closeRequested: 'pq:close-requested',
  closeNow: 'pq:close-now',
} as const;
