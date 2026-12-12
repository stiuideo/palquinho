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

  // A imagem do retrato já entrou como imagem da expressão "normal" (que estava vazia).
  await expect(page.getByLabel('Imagem da expressão normal', { exact: true })).toHaveValue(/.+/);

  // Importar direto numa expressão também funciona.
  await page.getByRole('button', { name: '+ expressão' }).click();
  await attach(page, 'Arquivo para Imagem da expressão expressão 2', 'ana sorrindo.png', 'image/png', PNG);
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
  expect(p.characters[0].portrait).toBe(p.characters[0].sprites[0].asset);
  expect((await mediaFiles(page, 'elenco')).sort()).toEqual(['ana-retrato.png', 'ana-sorrindo.png']);

  // Remover expressão pede confirmação.
  await page.getByRole('button', { name: 'Remover expressão sorrindo' }).click();
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.locator('#expr-1')).toBeVisible();
  await page.getByRole('button', { name: 'Remover expressão sorrindo' }).click();
  await page.getByRole('button', { name: 'Remover', exact: true }).click();
  await expect(page.locator('#expr-1')).toHaveCount(0);

  // Excluir pede confirmação.
  await page.getByRole('button', { name: 'Excluir personagem' }).click();
  await page.getByRole('button', { name: 'Excluir', exact: true }).click();
  await expect(page.getByText('Nenhum personagem ainda')).toBeVisible();
});

test('excluir personagem usado: cancelar, manter comandos e falas, ou apagar', async ({ page }) => {
  const seed = async (name: string) => {
    await newProject(page, name);
    await page.evaluate(async (name) => {
      const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(name);
      const f = await dir.getFileHandle('project.json');
      const p = JSON.parse(await (await f.getFile()).text());
      p.characters = [{ id: 'c1', name: 'Ana', color: '#C2566B', portrait: null, sprites: [{ expression: 'normal', asset: null }] }];
      p.scenes[0].commands = [
        { id: 'a', t: 'say', who: 'c1', text: { 'pt-BR': 'oi' } },
        { id: 'b', t: 'show', char: 'c1', expression: 'normal', x: 50, y: 0, scale: 1 },
        { id: 'c', t: 'say', who: null, text: { 'pt-BR': 'narra' } },
      ];
      const w = await f.createWritable();
      await w.write(JSON.stringify(p));
      await w.close();
    }, name);
    await page.reload();
    await page.getByRole('button', { name: 'Abrir projeto…' }).click();
    await page.getByTestId('save-state').waitFor();
    await tab(page, 'Elenco').click();
    await page.getByRole('button', { name: 'Excluir personagem' }).click();
  };

  await seed('manter');
  await expect(page.getByRole('alertdialog')).toContainText('2 comandos e falas');
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.locator('#char-name')).toHaveValue('Ana');
  await page.getByRole('button', { name: 'Excluir personagem' }).click();
  await page.getByRole('button', { name: 'Excluir e manter comandos e falas' }).click();
  await save(page);
  const kept = (await readProjectFile(page, 'manter')).scenes[0].commands;
  expect(kept).toMatchObject([{ id: 'a', t: 'say', who: '' }, { id: 'b', t: 'show', char: '' }, { id: 'c', t: 'say', who: null }]);

  await seed('apagar');
  await page.getByRole('button', { name: 'Excluir e apagar comandos e falas' }).click();
  await save(page);
  const left = (await readProjectFile(page, 'apagar')).scenes[0].commands;
  expect(left.map((c: { id: string }) => c.id)).toEqual(['c']);
});
