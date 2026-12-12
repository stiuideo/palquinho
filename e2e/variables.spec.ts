import { expect, test, type Page } from '@playwright/test';
import { newProject, node, readProjectFile, usePickerStub } from './helpers';

usePickerStub();

const save = async (page: Page) => {
  await page.keyboard.press('Control+s');
  await expect(page.getByTestId('save-state')).toHaveText('salvo');
};
const tab = (page: Page, name: string) => page.getByRole('navigation', { name: 'Seções' }).getByRole('button', { name });

test('criar variáveis dos 4 tipos, validar nome e salvar', async ({ page }) => {
  await newProject(page, 'vars');
  await tab(page, 'Variáveis').click();
  await expect(page.getByText('Nenhuma variável ainda')).toBeVisible();
  await page.getByRole('button', { name: '+ Criar a primeira variável' }).click();

  const name = page.getByLabel('Nome', { exact: true });
  await name.fill('afinidade');
  await page.getByLabel('Valor inicial').fill('3');

  // Nome inválido mostra o motivo e volta ao anterior ao sair do campo.
  await name.fill('minha var');
  await expect(page.getByRole('alert')).toContainText('sem espaços');
  await name.blur();
  await expect(name).toHaveValue('afinidade');

  await page.getByRole('button', { name: '+ Variável' }).click();
  await name.fill('Afinidade');
  await expect(page.getByRole('alert')).toContainText('Já existe');
  await name.fill('ajudou_ana');
  await page.getByLabel('Tipo', { exact: true }).selectOption('boolean');
  await page.getByLabel('Valor inicial').selectOption('v');

  await page.getByRole('button', { name: '+ Variável' }).click();
  await name.fill('inventario');
  await page.getByLabel('Tipo', { exact: true }).selectOption('list');
  await page.getByLabel('Novo item').fill('chave');
  await page.getByLabel('Novo item').press('Enter');
  await page.getByLabel('Novo item').fill('mapa');
  await page.getByRole('button', { name: '+ item' }).click();
  await page.getByRole('button', { name: 'Remover mapa' }).click();

  await page.getByRole('button', { name: '+ Variável' }).click();
  await name.fill('nome_jogador');
  await page.getByLabel('Tipo', { exact: true }).selectOption('text');
  await page.getByLabel('Valor inicial').fill('Eu');

  await save(page);
  const vars = (await readProjectFile(page, 'vars')).variables;
  expect(vars.map((v: { name: string; type: string; initial: unknown }) => [v.name, v.type, v.initial])).toEqual([
    ['afinidade', 'number', 3],
    ['ajudou_ana', 'boolean', true],
    ['inventario', 'list', ['chave']],
    ['nome_jogador', 'text', 'Eu'],
  ]);

  // Excluir pede confirmação.
  await page.getByRole('button', { name: 'Excluir variável' }).click();
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByRole('button', { name: /nome_jogador/ })).toBeVisible();
  await page.getByRole('button', { name: 'Excluir variável' }).click();
  await page.getByRole('button', { name: 'Excluir', exact: true }).click();
  await expect(page.getByRole('button', { name: /nome_jogador/ })).toHaveCount(0);
});

test('trocar de aba mantém o mapa como estava', async ({ page }) => {
  await newProject(page, 'abas');
  await page.getByRole('button', { name: '+ Cena' }).click();
  const before = await node(page, 'Nova cena 1').boundingBox();
  await tab(page, 'Variáveis').click();
  await expect(node(page, 'Nova cena 1')).toBeHidden();
  await tab(page, 'Mapa').click();
  expect(await node(page, 'Nova cena 1').boundingBox()).toEqual(before);
});

test('o tipo trava enquanto a variável é usada, e excluir limpa os usos', async ({ page }) => {
  await newProject(page, 'uso');
  // Projeto pré-pronto: uma variável usada por um "definir" na cena inicial.
  await page.evaluate(async () => {
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('uso');
    const f = await dir.getFileHandle('project.json');
    const p = JSON.parse(await (await f.getFile()).text());
    p.variables = [{ id: 'v1', name: 'afinidade', type: 'number', initial: 0 }];
    p.scenes[0].commands = [{ id: 'c1', t: 'set', assign: { var: 'v1', op: '+=', value: 1 } }];
    const w = await f.createWritable();
    await w.write(JSON.stringify(p));
    await w.close();
  });
  await page.reload();
  await page.getByRole('button', { name: 'Abrir projeto…' }).click();
  await page.getByTestId('save-state').waitFor();
  await tab(page, 'Variáveis').click();
  await expect(page.getByLabel('Tipo', { exact: true })).toBeDisabled();
  await expect(page.getByRole('region', { name: 'Variáveis' }).getByText('Início', { exact: true })).toBeVisible(); // "Usada em"
  await page.getByRole('button', { name: 'Excluir variável' }).click();
  await page.getByRole('button', { name: 'Excluir', exact: true }).click();
  await save(page);
  const p = await readProjectFile(page, 'uso');
  expect(p.variables).toEqual([]);
  expect(p.scenes[0].commands).toEqual([]);
});
