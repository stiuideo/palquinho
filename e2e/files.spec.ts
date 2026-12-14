import { expect, test } from '@playwright/test';
import { newProject, node, readProjectFile, useFolder, usePickerStub } from './helpers';

usePickerStub();

test('criar, editar, salvar e reabrir um projeto', async ({ page }) => {
  await newProject(page, 'Festa Junina');
  await expect(page.getByTestId('project-name')).toHaveText('Festa Junina');
  await expect(page.getByTestId('save-state')).toHaveText('salvo');
  await expect(node(page, 'Início')).toBeVisible();

  await page.getByRole('button', { name: '+ Cena' }).click();
  await page.getByLabel('Nome da cena').fill('Pátio');
  await expect(page.getByTestId('save-state')).toHaveText('● alterações não salvas');

  await page.keyboard.press('Control+s');
  await expect(page.getByTestId('save-state')).toHaveText('salvo');
  await expect(page.getByRole('status')).toHaveText('Projeto salvo.');

  const saved = await readProjectFile(page, 'Festa Junina');
  expect(saved.scenes.map((s: { name: string }) => s.name)).toEqual(['Início', 'Pátio']);

  await page.reload();
  await page.getByRole('button', { name: 'Abrir projeto…' }).click();
  await expect(node(page, 'Pátio')).toBeVisible();
});

test('não cria projeto por cima de outro', async ({ page }) => {
  await page.goto('/');
  await useFolder(page, 'ocupada', { 'project.json': '{}' });
  await page.getByRole('button', { name: 'Novo projeto…' }).click();
  await expect(page.getByRole('alert')).toContainText('já tem um projeto');
});

test('pasta sem projeto e arquivo corrompido dão mensagem clara', async ({ page }) => {
  await page.goto('/');
  await useFolder(page, 'vazia');
  await page.getByRole('button', { name: 'Abrir projeto…' }).click();
  await expect(page.getByRole('alert')).toContainText('não tem um project.json');

  await useFolder(page, 'estragada', { 'project.json': '{ "format": "palq' });
  await page.getByRole('button', { name: 'Abrir projeto…' }).click();
  await expect(page.getByRole('alert').last()).toContainText('corrompido');
});

test('fechar com alterações não salvas pergunta antes', async ({ page }) => {
  await newProject(page, 'fechar');
  await page.getByRole('button', { name: '+ Cena' }).click();

  const fechar = async () => {
    await page.getByRole('button', { name: 'Arquivo ▾' }).click();
    await page.getByRole('menuitem', { name: 'Fechar projeto' }).click();
  };
  await fechar();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByTestId('project-name')).toBeVisible();

  await fechar();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Novo projeto…' })).toBeVisible();
  expect((await readProjectFile(page, 'fechar')).scenes).toHaveLength(2);
});
