import { expect, test, type Page } from '@playwright/test';
import { newProject, node, readProjectFile, usePickerStub } from './helpers';

usePickerStub();

const save = async (page: Page) => {
  await page.keyboard.press('Control+s');
  await expect(page.getByTestId('save-state')).toHaveText('salvo');
};
const dragTo = async (page: Page, from: { x: number; y: number }, to: { x: number; y: number }) => {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 10 });
  await page.mouse.up();
};
const centerOf = async (page: Page, loc: ReturnType<Page['locator']>) => {
  const b = (await loc.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};

test('ligar cenas pelo círculo cria "Ir para"; remover a ligação tira o comando', async ({ page }) => {
  await newProject(page, 'ligar');
  await page.getByRole('button', { name: '+ Cena' }).click();
  const handle = page.getByRole('button', { name: 'Ligar Início a outra cena' });
  await dragTo(page, await centerOf(page, handle), await centerOf(page, node(page, 'Nova cena 1')));
  await expect(page.getByRole('status')).toContainText('Ligação criada: Início → Nova cena 1');
  const chip = page.getByRole('button', { name: 'Ligação Início → Nova cena 1: ir para' });
  await expect(chip).toBeVisible();
  await expect(page.getByText('ir para → Nova cena 1')).toBeVisible(); // painel "Esta cena leva a"

  await save(page);
  const start = (await readProjectFile(page, 'ligar')).scenes[0];
  expect(start.commands).toMatchObject([{ t: 'goto' }]);

  // Ligar de novo avisa que já estão ligadas.
  await dragTo(page, await centerOf(page, handle), await centerOf(page, node(page, 'Nova cena 1')));
  await expect(page.getByRole('status').last()).toHaveText('Essas cenas já estão ligadas.');

  await chip.click();
  await page.getByRole('button', { name: 'Remover ligação' }).click();
  await expect(chip).toHaveCount(0);
  await save(page);
  expect((await readProjectFile(page, 'ligar')).scenes[0].commands).toEqual([]);
});

test('soltar a ligação no vazio não cria nada', async ({ page }) => {
  await newProject(page, 'vazio');
  const h = await centerOf(page, page.getByRole('button', { name: 'Ligar Início a outra cena' }));
  await dragTo(page, h, { x: h.x + 300, y: h.y + 300 });
  await expect(page.getByTestId('save-state')).toHaveText('salvo');
});

test('comentário: escrever, mudar cor, arrastar e excluir', async ({ page }) => {
  await newProject(page, 'comentario');
  await page.getByRole('button', { name: '+ Comentário' }).click();
  await page.keyboard.type('afinidade sobe!'); // o texto já recebe o foco
  await page.getByRole('button', { name: 'Cor #F4B8C0' }).click();
  const box0 = (await page.getByLabel('Texto do comentário').boundingBox())!;
  await dragTo(page, { x: box0.x - 4, y: box0.y - 4 }, { x: box0.x + 96, y: box0.y + 46 });
  await save(page);
  const note = (await readProjectFile(page, 'comentario')).notes[0];
  expect(note).toMatchObject({ text: 'afinidade sobe!', color: '#F4B8C0' });

  await page.getByRole('button', { name: 'Excluir', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Excluir' }).click();
  await expect(page.getByLabel('Texto do comentário')).toHaveCount(0);
  await save(page);
  expect((await readProjectFile(page, 'comentario')).notes).toEqual([]);
  expect(note.x).not.toBe(0);
});

test('zona: renomear, redimensionar, ficar atrás das cenas e excluir', async ({ page }) => {
  await newProject(page, 'zona');
  await page.getByRole('button', { name: '+ Zona' }).click();
  await page.getByLabel('Nome da zona').fill('Ramificação da Ana');
  const r = await centerOf(page, page.getByLabel('Redimensionar zona'));
  await dragTo(page, r, { x: r.x + 100, y: r.y + 50 });
  await save(page);
  const z = (await readProjectFile(page, 'zona')).zones[0];
  expect(z).toMatchObject({ title: 'Ramificação da Ana', w: 400, h: 250 });

  // Clicar numa cena por cima da zona seleciona a cena, não a zona.
  const zoneIndex = await page.locator('.zone').evaluate((el) => getComputedStyle(el).zIndex);
  const sceneIndex = await node(page, 'Início').evaluate((el) => getComputedStyle(el).zIndex);
  expect(Number(zoneIndex)).toBeLessThan(Number(sceneIndex));

  await page.locator('.zone').click({ position: { x: 150, y: 120 } });
  await page.getByRole('button', { name: 'Excluir', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Excluir' }).click();
  await expect(page.locator('.zone')).toHaveCount(0);
});
