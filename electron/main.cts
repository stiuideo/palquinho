// Processo principal do Palquinho no Windows: abre a janela e cuida dos arquivos.
// A janela (o editor) não tem acesso livre ao computador: pede tudo por aqui (ipc.ts).

import { app, BrowserWindow, dialog, ipcMain, Menu, net, protocol, session, shell } from 'electron';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Granted } from './files.cjs';
import { IPC } from './ipc.cjs';

const DIST = path.join(__dirname, '..', 'dist');
const ORIGIN = 'app://palquinho';
const CSP = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:", "media-src 'self' blob: data:", "font-src 'self' data:",
  "connect-src 'self' blob: data:", "object-src 'none'", "base-uri 'none'", "frame-src 'none'",
].join('; ');

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
// Testes automáticos usam uma pasta de dados própria (não mexe na sua).
if (process.env.PALQUINHO_TEST_DATA) app.setPath('userData', process.env.PALQUINHO_TEST_DATA);
if (!app.requestSingleInstanceLock()) app.quit();

let win: BrowserWindow | null = null;
let allowClose = false;
const granted = new Granted(path.join(app.getPath('userData'), 'pastas-autorizadas.json'));

function createWindow() {
  win = new BrowserWindow({
    width: 1400, height: 880, minWidth: 900, minHeight: 600, show: false, backgroundColor: '#F1EADB', title: 'Palquinho',
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  });
  win.once('ready-to-show', () => win?.show());
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url); // links abrem no navegador, nunca dentro do app
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(ORIGIN)) e.preventDefault(); });
  // Fechar com alterações não salvas: o editor bloqueia (beforeunload) e aqui pedimos para ele perguntar.
  win.webContents.on('will-prevent-unload', (e) => {
    if (allowClose) e.preventDefault();
    else win?.webContents.send(IPC.closeRequested);
  });
  void win.loadURL(`${ORIGIN}/index.html`);
}

function registerIpc() {
  const sender = (e: Electron.IpcMainInvokeEvent) => {
    if (!win || e.sender !== win.webContents || !e.senderFrame?.url.startsWith(ORIGIN)) throw new Error('Origem não autorizada.');
  };
  ipcMain.handle(IPC.pickFolder, async (e, title: unknown) => {
    sender(e);
    const r = await dialog.showOpenDialog(win!, { title: typeof title === 'string' ? title : 'Escolher pasta', properties: ['openDirectory', 'createDirectory'] });
    const dir = r.canceled ? undefined : r.filePaths[0];
    if (!dir) return null;
    await granted.allow(dir);
    return { path: dir, name: path.basename(dir) };
  });
  ipcMain.handle(IPC.reopenFolder, async (e, dir: unknown) => {
    sender(e);
    if (typeof dir !== 'string' || !granted.isAllowed(dir)) return null;
    try { if (!(await fs.stat(dir)).isDirectory()) return null; } catch { return null; }
    return { path: dir, name: path.basename(dir) };
  });
  ipcMain.handle(IPC.list, async (e, root: string, parts: unknown) => {
    sender(e);
    const items = await fs.readdir(granted.resolve(root, parts), { withFileTypes: true });
    return items.map((d) => ({ name: d.name, kind: d.isDirectory() ? 'directory' : 'file' }));
  });
  ipcMain.handle(IPC.read, async (e, root: string, parts: unknown) => {
    sender(e);
    return new Uint8Array(await fs.readFile(granted.resolve(root, parts)));
  });
  ipcMain.handle(IPC.write, async (e, root: string, parts: unknown, data: unknown) => {
    sender(e);
    if (!(data instanceof Uint8Array)) throw new Error('Dados inválidos.');
    const file = granted.resolve(root, parts);
    // Grava num arquivo temporário e troca: se faltar luz no meio, o arquivo antigo continua inteiro.
    const tmp = file + '.palquinho-tmp';
    await fs.writeFile(tmp, data);
    await fs.rename(tmp, file);
  });
  ipcMain.handle(IPC.mkdir, async (e, root: string, parts: unknown, create: unknown) => {
    sender(e);
    const dir = granted.resolve(root, parts);
    if (create) await fs.mkdir(dir, { recursive: true });
    else if (!(await fs.stat(dir)).isDirectory()) throw new Error('Não é uma pasta.');
  });
  ipcMain.handle(IPC.saveDialog, async (e, suggested: unknown, filters: unknown) => {
    sender(e);
    const r = await dialog.showSaveDialog(win!, {
      defaultPath: typeof suggested === 'string' ? path.basename(suggested) : undefined,
      filters: Array.isArray(filters) ? (filters as Electron.FileFilter[]) : undefined,
    });
    if (r.canceled || !r.filePath) return null;
    return { id: granted.allowFile(r.filePath), name: path.basename(r.filePath) };
  });
  ipcMain.handle(IPC.writeSaved, async (e, id: unknown, data: unknown) => {
    sender(e);
    if (typeof id !== 'string' || !(data instanceof Uint8Array)) throw new Error('Dados inválidos.');
    await fs.writeFile(granted.takeFile(id), data);
  });
  ipcMain.handle(IPC.closeNow, (e) => {
    sender(e);
    allowClose = true;
    win?.close();
  });
}

void app.whenReady().then(async () => {
  await granted.load();
  Menu.setApplicationMenu(null); // o Palquinho tem o próprio menu Arquivo
  session.defaultSession.setPermissionRequestHandler((_wc, _perm, done) => done(false));
  protocol.handle('app', (req) => {
    const url = new URL(req.url);
    const file = path.resolve(DIST, '.' + decodeURIComponent(url.pathname));
    if (url.host !== 'palquinho' || !file.startsWith(DIST + path.sep)) return new Response('Não encontrado', { status: 404 });
    return net.fetch(pathToFileURL(file).toString()).then((r) => {
      const headers = new Headers(r.headers);
      headers.set('Content-Security-Policy', CSP);
      return new Response(r.body, { status: r.status, headers });
    });
  });
  registerIpc();
  createWindow();
});
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => app.quit());
