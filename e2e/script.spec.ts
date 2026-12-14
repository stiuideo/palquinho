import { expect, test, type Page } from '@playwright/test';
import { newProject, readProjectFile, usePickerStub } from './helpers';

usePickerStub();

const tab = (page: Page, name: string) => page.getByRole('navigation', { name: 'Seções' }).getByRole('button', { name });
const script = (page: Page) => page.getByLabel('Roteiro da cena');
const cards = (page: Page) => page.locator('[data-cmd]');

async function withAna(page: Page, name: string) {
  await newProject(page, name);
  await tab(page, 'Elenco').click();
  await page.getByRole('button', { name: '+ Criar o primeiro personagem' }).click();
  await page.locator('#char-name').fill('Ana');
  await tab(page, 'Mapa').click();
}

test('escrever no roteiro vira blocos ao trocar de linha; blocos viram roteiro', async ({ page }) => {
  await withAna(page, 'roteiro');
  // Um bloco feito em Blocos aparece no texto.
  await page.getByLabel('Tipo de comando').selectOption({ label: 'Fim do jogo' });
  await page.getByRole('button', { name: 'Adicionar' }).click();
  await page.getByRole('button', { name: 'Roteiro' }).click();
  await expect(script(page)).toHaveValue('[fim]');

  await script(page).fill('[mostrar Ana]\nAna: Oi, tudo bem?\nNarração solta.\n[fim]');
  await script(page).press('Control+Home'); // muda de linha → aplica
  await expect(page.getByTestId('stage').locator('[data-char="Ana"]')).toBeVisible();
  await page.getByRole('button', { name: 'Blocos' }).click();
  await expect(cards(page)).toHaveCount(4);
  await expect(cards(page).nth(1).getByLabel('Texto', { exact: true })).toHaveValue('Oi, tudo bem?');

  // Ida e volta: o texto gerado de novo é o mesmo.
  await page.getByRole('button', { name: 'Roteiro' }).click();
  await expect(script(page)).toHaveValue('[mostrar Ana, normal]\nAna: Oi, tudo bem?\nNarração solta.\n[fim]');
});

test('erro só aparece fora da linha em edição; trocar de modo com erro pergunta', async ({ page }) => {
  await withAna(page, 'erros');
  await page.getByRole('button', { name: 'Roteiro' }).click();
  await script(page).fill('Ana: antes');
  await script(page).press('End');
  await script(page).pressSequentially('\n[voar alto]');
  // Ainda na linha 2: nada de erro na cara.
  await expect(page.getByRole('list', { name: 'Erros do roteiro' })).toHaveCount(0);
  await script(page).press('Enter');
  await expect(page.getByRole('listitem')).toContainText('Linha 2: Comando [voar] não existe.');

  // Trocar para Blocos pergunta; voltar mantém o texto.
  await page.getByRole('button', { name: 'Blocos' }).click();
  await page.getByRole('button', { name: 'Voltar ao roteiro' }).click();
  await expect(script(page)).toHaveValue('Ana: antes\n[voar alto]\n');
  // Ir mesmo assim descarta a linha com erro.
  await page.getByRole('button', { name: 'Blocos' }).click();
  await page.getByRole('button', { name: 'Ir para Blocos mesmo assim' }).click();
  await expect(cards(page)).toHaveCount(1);
});

test('salvar aplica o roteiro aberto', async ({ page }) => {
  await withAna(page, 'salvar');
  await page.getByRole('button', { name: 'Roteiro' }).click();
  await script(page).fill('Ana (normal): Olá!\n~ ?');
  await page.keyboard.press('Control+s');
  await expect(page.getByTestId('save-state')).toHaveText('salvo');
  const p = await readProjectFile(page, 'salvar');
  expect(p.scenes[0].commands.map((c: { t: string }) => c.t)).toEqual(['expr', 'say', 'set']);
});

test('Tab completa nomes, comandos e variáveis', async ({ page }) => {
  await withAna(page, 'tab');
  await tab(page, 'Variáveis').click();
  await page.getByRole('button', { name: '+ Criar a primeira variável' }).click();
  await page.locator('#var-name').fill('afinidade');
  await tab(page, 'Mapa').click();
  await page.getByRole('button', { name: 'Roteiro' }).click();

  const s = script(page);
  await s.focus();
  await s.pressSequentially('an');
  await expect(page.getByRole('option', { name: 'Ana' })).toBeVisible();
  await s.press('Tab');
  await expect(s).toHaveValue('Ana: ');
  await s.pressSequentially('Oi!\n[fu');
  await expect(page.getByRole('listbox', { name: 'Sugestões do roteiro' })).toBeVisible();
  await s.press('Tab');
  await expect(s).toHaveValue('Ana: Oi!\n[fundo ');
  await s.press('Escape'); // fecha só as sugestões
  await s.press('Control+a');
  await s.pressSequentially('~ af');
  await s.press('Tab');
  await s.pressSequentially(' ');
  await expect(page.getByRole('option', { name: '+=' })).toBeVisible();
  await s.pressSequentially('+= 1');
  await expect(s).toHaveValue('~ afinidade += 1');

  // Clique escolhe outra sugestão; sem sugestão, o Tab mantém o cursor no campo.
  await s.press('Control+a');
  await s.pressSequentially('[m');
  await page.getByRole('option', { name: '[música' }).click();
  await expect(s).toHaveValue('[música ');
  await s.press('Control+a');
  await s.pressSequentially('texto qualquer sem sugestão zzz');
  await s.press('Tab');
  await expect(s).toBeFocused(); // Tab sem sugestão não tira o cursor do campo
  await expect(s).toHaveValue('texto qualquer sem sugestão zzz');
  await s.press('Shift+Tab');
  await expect(s).not.toBeFocused(); // Shift+Tab sai
});
