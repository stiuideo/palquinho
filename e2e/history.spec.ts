import { expect, test, type Page } from '@playwright/test';
import { newProject, node, readProjectFile, useFolder, usePickerStub } from './helpers';

usePickerStub();

const undoBtn = (page: Page) => page.getByRole('button', { name: 'Desfazer' });
const redoBtn = (page: Page) => page.getByRole('button', { name: 'Refazer' });
const menu = async (page: Page, item: string) => {
  await page.getByRole('button', { name: 'Arquivo ▾' }).click();
  await page.getByRole('menuitem', { name: item }).click();
};

test('desfazer e refazer no mapa, com botões e atalhos; volta a "salvo"', async ({ page }) => {
  await newProject(page, 'hist');
  await expect(undoBtn(page)).toBeDisabled();
  await page.getByRole('button', { name: '+ Cena' }).click();
  await page.getByRole('button', { name: '+ Cena' }).click();
  await expect(page.locator('[aria-label^="Cena "][aria-pressed]')).toHaveCount(3);
  await undoBtn(page).click();
  await expect(page.locator('[aria-label^="Cena "][aria-pressed]')).toHaveCount(2);
  await page.keyboard.press('Control+z');
  await expect(page.locator('[aria-label^="Cena "][aria-pressed]')).toHaveCount(1);
  await expect(page.getByTestId('save-state')).toHaveText('salvo');
  await page.keyboard.press('Control+y');
  await expect(page.locator('[aria-label^="Cena "][aria-pressed]')).toHaveCount(2);
  await page.keyboard.press('Control+Shift+z');
  await expect(page.locator('[aria-label^="Cena "][aria-pressed]')).toHaveCount(3);
  await expect(redoBtn(page)).toBeDisabled();
});

test('digitar num campo vira um passo só; o roteiro acompanha o desfazer', async ({ page }) => {
  await newProject(page, 'hist2');
  const title = page.getByLabel('Nome da cena');
  await title.fill('');
  await title.pressSequentially('Abertura');
  await page.keyboard.press('Control+z'); // desfaz a digitação inteira
  await expect(title).toHaveValue('Início');
  await expect(node(page, 'Início')).toBeVisible();

  await page.getByRole('button', { name: 'Roteiro' }).click();
  const script = page.getByLabel('Roteiro da cena');
  await script.fill('Primeira.\n[fim]');
  await script.press('Control+Home'); // aplica
  await page.getByLabel('Nome da cena').click();
  await undoBtn(page).click();
  await expect(script).toHaveValue('');
  await redoBtn(page).click();
  await expect(script).toHaveValue('Primeira.\n[fim]');
});

test('salvar como copia projeto e mídia para a pasta nova; recentes reabrem', async ({ page }) => {
  await newProject(page, 'orig');
  await page.evaluate(async () => {
    const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('orig')).getDirectoryHandle('media');
    const w = await (await dir.getFileHandle('fundo.png', { create: true })).createWritable();
    await w.write('png');
    await w.close();
  });
  await page.getByRole('button', { name: '+ Cena' }).click();
  await useFolder(page, 'copia');
  await page.keyboard.press('Control+Shift+S');
  await expect(page.getByTestId('project-name')).toHaveText('copia');
  await expect(page.getByTestId('save-state')).toHaveText('salvo');
  const copy = await readProjectFile(page, 'copia');
  expect(copy).toMatchObject({ name: 'copia' });
  expect(copy.scenes).toHaveLength(2);
  expect((await readProjectFile(page, 'orig')).scenes).toHaveLength(1); // o original não muda
  const media = await page.evaluate(async () => {
    const dir = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('copia')).getDirectoryHandle('media');
    return (await (await dir.getFileHandle('fundo.png')).getFile()).text();
  });
  expect(media).toBe('png');

  await menu(page, 'Fechar projeto');
  const recents = page.getByRole('region', { name: 'Projetos recentes' });
  await expect(recents.getByRole('button', { name: /^copia/ })).toBeVisible();
  await expect(recents.getByRole('button', { name: /^orig/ })).toBeVisible();
  await page.reload(); // a lista fica guardada no navegador
  await recents.getByRole('button', { name: /^orig/ }).click();
  await expect(page.getByTestId('project-name')).toHaveText('orig');
});

test('abrir outro projeto com alterações pergunta: cancelar, não salvar', async ({ page }) => {
  await newProject(page, 'um');
  await page.getByRole('button', { name: '+ Cena' }).click();
  await menu(page, 'Abrir…');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByTestId('project-name')).toHaveText('um');

  await useFolder(page, 'um');
  await menu(page, 'Abrir…');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Não salvar' }).click();
  await expect(page.getByTestId('save-state')).toHaveText('salvo');
  await expect(page.locator('[aria-label^="Cena "][aria-pressed]')).toHaveCount(1); // a cena nova não foi salva
  await expect(undoBtn(page)).toBeDisabled();
});
