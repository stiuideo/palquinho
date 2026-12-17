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
  await expect(play.locator('.pq-box')).toContainText('Ana');
  await expect(play.locator('.pq-box')).toContainText('Oi, tudo bem?');
  await expect(play.locator('[data-char="Ana"]')).toBeVisible();

  await play.getByTestId('play-stage').click();
  await expect(play.locator('.pq-box')).toContainText('Narração solta.');
  await page.keyboard.press('Space');
  await expect(play.getByRole('button', { name: 'Seguir' })).toBeVisible();
  await play.getByRole('button', { name: 'Seguir' }).click();
  // Opção sem cena de destino: o jogo segue e avisa.
  await expect(play.getByTestId('play-end')).toBeVisible();
  await expect(play.getByRole('status', { name: 'Avisos do playtest' })).toContainText('sem cena de destino');

  await play.getByRole('button', { name: 'Variáveis' }).click();
  await expect(play.getByLabel('Variáveis do jogo')).toBeVisible();

  await play.getByRole('button', { name: 'Jogar de novo' }).click();
  await expect(play.locator('.pq-box')).toContainText('Oi, tudo bem?');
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
  await expect(play.locator('.pq-box')).toContainText('Primeira fala.');
  await page.getByRole('button', { name: '✕ Fechar' }).click();
  await expect(play).toBeHidden();
  await expect(script(page)).toHaveValue('Primeira fala.\n[fim]');
});

test('como o jogador: menu, salvamento automático, Continuar e escolha pelo número', async ({ page }) => {
  await newProject(page, 'play3');
  await page.getByRole('button', { name: 'Roteiro' }).click();
  await script(page).fill('Fala um.\nFala dois.\n? Ir -> ?\n? Ficar -> ?\nDepois da escolha.');
  await script(page).press('Control+Home');
  await page.getByRole('button', { name: '▶ Jogar', exact: true }).click();
  const play = page.getByRole('dialog', { name: 'Playtest' });
  await play.getByRole('button', { name: 'Como o jogador' }).click();
  await expect(play.getByRole('heading', { name: 'play3' })).toBeVisible();
  await expect(play.getByRole('button', { name: 'Continuar' })).toHaveCount(0);
  await play.getByRole('button', { name: 'Nova partida' }).click();
  await expect(play.locator('.pq-box')).toContainText('Fala um.');
  await page.keyboard.press('Enter');
  await expect(play.locator('.pq-box')).toContainText('Fala dois.');
  await play.getByRole('button', { name: 'Menu', exact: true }).click();
  await play.getByRole('button', { name: 'Continuar' }).click();
  await expect(play.locator('.pq-box')).toContainText('Fala dois.');
  await page.keyboard.press('Space');
  await expect(play.locator('.pq-choice')).toHaveCount(2);
  await expect(play.locator('.pq-box')).toContainText('Fala dois.'); // a última fala fica visível na escolha
  await page.keyboard.press('2');
  await expect(play.locator('.pq-box')).toContainText('Depois da escolha.');
  await page.keyboard.press('Space');
  await expect(play.locator('.pq-box')).toContainText('Fim.');
  await play.locator('.pq-box').click(); // volta ao menu; o fim apaga o salvamento
  await expect(play.getByRole('button', { name: 'Nova partida' })).toBeVisible();
  await expect(play.getByRole('button', { name: 'Continuar' })).toHaveCount(0);
});

test('jogo mudou: o progresso antigo é descartado', async ({ page }) => {
  await newProject(page, 'play4');
  await page.getByRole('button', { name: 'Roteiro' }).click();
  await script(page).fill('Um.\nDois.');
  await script(page).press('Control+Home');
  await page.getByRole('button', { name: '▶ Jogar', exact: true }).click();
  const play = page.getByRole('dialog', { name: 'Playtest' });
  await play.getByRole('button', { name: 'Como o jogador' }).click();
  await play.getByRole('button', { name: 'Nova partida' }).click();
  await page.keyboard.press('Space');
  await page.keyboard.press('Escape');
  await script(page).fill('Um.\nDois mudado.');
  await script(page).press('Control+Home');
  await page.getByRole('button', { name: '▶ Jogar', exact: true }).click();
  await play.getByRole('button', { name: 'Como o jogador' }).click();
  await expect(play.getByRole('button', { name: 'Nova partida' })).toBeVisible();
  await expect(play.getByRole('button', { name: 'Continuar' })).toHaveCount(0);
});
