import { expect, test, type Page } from '@playwright/test';
import { newProject, usePickerStub } from './helpers';

usePickerStub();

const tab = (page: Page, name: string) => page.getByRole('navigation', { name: 'Seções' }).getByRole('button', { name });
const script = (page: Page) => page.getByLabel('Roteiro da cena');

test('jogar do começo: falas, escolha, aviso de pendência, fim, recomeçar e fechar', async ({ page }) => {
  await newProject(page, 'play');
  await tab(page, 'Elenco').click();
  await page.getByRole('button', { name: '+ Criar o primeiro personagem' }).click();
  await page.locator('#char-name').fill('Ana');
  await tab(page, 'Variáveis').click();
  await page.getByRole('button', { name: /Nova variável|Criar a primeira variável/ }).first().click();
  await tab(page, 'Mapa').click();

  await page.getByRole('button', { name: 'Roteiro' }).click();
  await script(page).fill('[mostrar Ana]\nAna: Oi, tudo bem?\nNarração solta.\n? Seguir -> ?\n? Parar -> ?\n[fim]');
  await script(page).press('Control+Home');

  await page.getByRole('button', { name: '▶ Jogar', exact: true }).click();
  const play = page.getByRole('dialog', { name: 'Playtest' });
  await expect(play.getByTestId('play-line')).toContainText('Ana');
  await expect(play.getByTestId('play-line')).toContainText('Oi, tudo bem?');
  await expect(play.locator('[data-char="Ana"]')).toBeVisible();

  await play.getByTestId('play-stage').click();
  await expect(play.getByTestId('play-line')).toContainText('Narração solta.');
  await page.keyboard.press('Space');
  await expect(play.getByRole('button', { name: 'Seguir' })).toBeVisible();
  await play.getByRole('button', { name: 'Seguir' }).click();
  // Opção sem cena de destino: o jogo segue e avisa.
  await expect(play.getByTestId('play-end')).toBeVisible();
  await expect(play.getByRole('status', { name: 'Avisos do playtest' })).toContainText('sem cena de destino');

  await play.getByRole('button', { name: 'Variáveis' }).click();
  await expect(play.getByLabel('Variáveis do jogo')).toBeVisible();

  await play.getByRole('button', { name: 'Jogar de novo' }).click();
  await expect(play.getByTestId('play-line')).toContainText('Oi, tudo bem?');
  await page.keyboard.press('Escape');
  await expect(play).toBeHidden();
  await expect(page.getByTestId('project-name')).toBeVisible();
});

test('jogar daqui começa na cena escolhida e o editor não é alterado', async ({ page }) => {
  await newProject(page, 'play2');
  await page.getByRole('button', { name: 'Roteiro' }).click();
  await script(page).fill('Primeira fala.\n[fim]');
  await script(page).press('Control+Home');
  await page.getByRole('button', { name: '▶ Jogar daqui' }).click();
  const play = page.getByRole('dialog', { name: 'Playtest' });
  await expect(play.getByTestId('play-line')).toContainText('Primeira fala.');
  await page.getByRole('button', { name: '✕ Fechar' }).click();
  await expect(play).toBeHidden();
  await expect(script(page)).toHaveValue('Primeira fala.\n[fim]');
});
