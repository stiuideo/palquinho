/// <reference types="node" />
import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdtempSync, readdirSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

let app: ElectronApplication;
let page: Page;
let base: string;

/** Os diálogos do Windows não dá para clicar num teste: trocamos por respostas prontas (no processo principal). */
const nextFolder = (dir: string) => app.evaluate(({ dialog }, dir) => {
  dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [dir] })) as typeof dialog.showOpenDialog;
}, dir);
const nextSave = (file: string) => app.evaluate(({ dialog }, file) => {
  dialog.showSaveDialog = (async () => ({ canceled: false, filePath: file })) as typeof dialog.showSaveDialog;
}, file);
const folder = (name: string) => { const d = path.join(base, name); return d; };

test.beforeEach(async () => {
  base = mkdtempSync(path.join(tmpdir(), 'pq-electron-'));
  const env = { ...process.env, PALQUINHO_TEST_DATA: path.join(base, 'dados') };
  // No GitHub Actions (Windows) testamos o programa já empacotado; aqui, direto do código.
  const exe = process.env.PALQUINHO_EXE;
  app = await electron.launch(exe ? { executablePath: exe, args: [], env } : { args: ['.'], cwd: process.cwd(), env });
  page = await app.firstWindow();
});
test.afterEach(async () => { await app?.close().catch(() => undefined); });

test('abre, cria projeto, salva, reabre pelos recentes e exporta .zip', async () => {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await expect(page.getByRole('button', { name: 'Novo projeto…' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.dataset.desktop)).toBe('true');

  const { mkdirSync } = await import('node:fs');
  mkdirSync(folder('Minha história'));
  await nextFolder(folder('Minha história'));
  await page.getByRole('button', { name: 'Novo projeto…' }).click();
  await expect(page.getByTestId('project-name')).toHaveText('Minha história');
  expect(JSON.parse(readFileSync(path.join(folder('Minha história'), 'project.json'), 'utf8')).name).toBe('Minha história');

  await page.getByRole('button', { name: 'Roteiro' }).click();
  await page.getByLabel('Roteiro da cena').fill('Olá do desktop.\n[fim]');
  await page.getByLabel('Roteiro da cena').press('Control+Home');
  await page.keyboard.press('Control+s');
  await expect(page.getByTestId('save-state')).toHaveText('salvo');
  expect(readFileSync(path.join(folder('Minha história'), 'project.json'), 'utf8')).toContain('Olá do desktop.');

  await page.getByRole('button', { name: 'Arquivo ▾' }).click();
  await page.getByRole('menuitem', { name: 'Fechar projeto' }).click();
  await page.getByRole('region', { name: 'Projetos recentes' }).getByRole('button', { name: /^Minha história/ }).click();
  await expect(page.getByTestId('project-name')).toHaveText('Minha história');

  await nextSave(path.join(base, 'jogo.zip'));
  await page.getByRole('button', { name: '⇩ Exportar' }).click();
  await page.getByRole('dialog', { name: 'Exportar jogo' }).getByRole('button', { name: 'Salvar arquivo' }).click();
  await expect.poll(() => existsSync(path.join(base, 'jogo.zip'))).toBe(true);
  expect(readFileSync(path.join(base, 'jogo.zip')).subarray(0, 2).toString()).toBe('PK');

  await page.getByRole('button', { name: '▶ Jogar', exact: true }).click();
  await expect(page.locator('.pq-box')).toContainText('Olá do desktop.');
  expect(errors).toEqual([]); // nada bloqueado pela política de segurança (CSP)
});

test('segurança: a janela não lê pastas que não foram escolhidas e não navega para fora', async () => {
  const outside = await page.evaluate(async (p) => {
    try { await window.palquinhoDesktop!.list(p, []); return 'leu'; } catch { return 'recusou'; }
  }, base);
  expect(outside).toBe('recusou');
  expect(await page.evaluate(() => typeof (window as unknown as { require?: unknown }).require)).toBe('undefined');
  await page.evaluate(() => { location.href = 'https://example.com'; });
  await page.waitForTimeout(300);
  expect(page.url()).toContain('app://palquinho');
});

test('fechar a janela com alterações pergunta antes', async () => {
  const { mkdirSync } = await import('node:fs');
  mkdirSync(folder('p2'));
  await nextFolder(folder('p2'));
  await page.getByRole('button', { name: 'Novo projeto…' }).click();
  await page.getByRole('button', { name: '+ Cena' }).click();
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.close());
  const dlg = page.getByRole('alertdialog', { name: 'Salvar as alterações?' });
  await expect(dlg).toBeVisible();
  await dlg.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByTestId('project-name')).toBeVisible();
  const closed = app.waitForEvent('close');
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.close());
  await page.getByRole('alertdialog').getByRole('button', { name: 'Salvar', exact: true }).click();
  await closed;
  expect(readdirSync(folder('p2'))).toContain('project.json');
  expect(JSON.parse(readFileSync(path.join(folder('p2'), 'project.json'), 'utf8')).scenes).toHaveLength(2);
});
