import { expect, test, type Page } from '@playwright/test';
import { newProject, readProjectFile, usePickerStub } from './helpers';

usePickerStub();

const save = async (page: Page) => {
  await page.keyboard.press('Control+s');
  await expect(page.getByTestId('save-state')).toHaveText('salvo');
};
const tab = (page: Page, name: string) => page.getByRole('navigation', { name: 'Seções' }).getByRole('button', { name });

// PNG de 1x1 pixel.
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

/** Escolhe um arquivo no campo de arquivo (criado dentro da página, sem depender do Node). */
const attach = (page: Page, label: string, name: string, type: string, base64: string) =>
  page.getByLabel(label, { exact: true }).evaluate((el, f) => {
    const bytes = Uint8Array.from(atob(f.base64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], f.name, { type: f.type }));
    (el as HTMLInputElement).files = dt.files;
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, { name, type, base64 });

const mediaFiles = (page: Page, folder: string) =>
  page.evaluate(async (folder) => {
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(folder);
    const media = await dir.getDirectoryHandle('media');
    const out: string[] = [];
    for await (const k of (media as unknown as { keys(): AsyncIterable<string> }).keys()) out.push(k);
    return out;
  }, folder);

test('criar personagem, importar imagens, renomear expressão e salvar', async ({ page }) => {
  await newProject(page, 'elenco');
  await tab(page, 'Elenco').click();
  await expect(page.getByText('Nenhum personagem ainda')).toBeVisible();
  await page.getByRole('button', { name: '+ Criar o primeiro personagem' }).click();

  const name = page.locator('#char-name');
  await name.fill('Ana');
  await name.fill('A: B');
  await expect(page.getByRole('alert')).toContainText('caracteres');
  await name.blur();
  await expect(name).toHaveValue('Ana');
  await page.getByRole('button', { name: 'Cor #3F7FA6' }).click();

  // Retrato: importa um arquivo.
  await attach(page, 'Arquivo para Retrato', 'Ana Retrato.png', 'image/png', PNG);
  await expect(page.getByLabel('Retrato', { exact: true })).toHaveValue(/.+/);

  // A miniatura mostra a imagem importada (lida de media/).
  await expect(page.locator('div[aria-hidden]').first()).toHaveCSS('background-image', /blob:/);

  // Expressão "normal" com imagem; nova expressão renomeada.
  await attach(page, 'Arquivo para Imagem da expressão normal', 'ana normal.png', 'image/png', PNG);
  await page.getByRole('button', { name: '+ expressão' }).click();
  await page.locator('#expr-1').fill('sorrindo');
  await page.locator('#expr-1').fill('normal');
  await expect(page.getByRole('alert')).toContainText('Já existe');
  await page.locator('#expr-1').fill('sorrindo');

  // Arquivo que não é imagem é recusado.
  await attach(page, 'Arquivo para Retrato', 'x.txt', 'text/plain', btoa('oi'));
  await expect(page.getByRole('alert').filter({ hasText: 'PNG, JPG ou WebP' })).toBeVisible();

  await save(page);
  const p = await readProjectFile(page, 'elenco');
  expect(p.characters[0]).toMatchObject({ name: 'Ana', color: '#3F7FA6' });
  expect(p.characters[0].sprites.map((s: { expression: string }) => s.expression)).toEqual(['normal', 'sorrindo']);
  expect(p.assets).toHaveLength(2);
  expect((await mediaFiles(page, 'elenco')).sort()).toEqual(['ana-normal.png', 'ana-retrato.png']);

  // Excluir pede confirmação.
  await page.getByRole('button', { name: 'Excluir personagem' }).click();
  await page.getByRole('button', { name: 'Excluir', exact: true }).click();
  await expect(page.getByText('Nenhum personagem ainda')).toBeVisible();
});
