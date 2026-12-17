import { expect, test, type Page } from '@playwright/test';
import { newProject, useFolder, usePickerStub } from './helpers';

usePickerStub();
test.beforeEach(async ({ page }) => {
  // "Salvar como" do sistema: grava num arquivo do armazenamento privado do navegador.
  await page.addInitScript(() => {
    (window as unknown as { showSaveFilePicker: unknown }).showSaveFilePicker = async (o: { suggestedName: string }) =>
      (await navigator.storage.getDirectory()).getFileHandle('exportado.' + o.suggestedName.split('.').pop(), { create: true });
  });
});

const readText = (page: Page, path: string[]) => page.evaluate(async (path) => {
  let d = await navigator.storage.getDirectory();
  for (const p of path.slice(0, -1)) d = await d.getDirectoryHandle(p);
  return (await (await d.getFileHandle(path.at(-1)!)).getFile()).text();
}, path);

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

async function story(page: Page, name: string) {
  await newProject(page, name);
  await page.getByLabel('Tipo de comando').selectOption({ label: 'Trocar fundo' });
  await page.getByRole('button', { name: 'Adicionar' }).click();
  await page.getByLabel('Arquivo para Imagem do fundo', { exact: true }).evaluate((el, b64) => {
    const dt = new DataTransfer();
    dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'fundo.png', { type: 'image/png' }));
    (el as HTMLInputElement).files = dt.files;
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, PNG);
  await expect(page.getByText('pendência')).toHaveCount(0);
  await page.getByRole('button', { name: 'Roteiro' }).click();
  const s = page.getByLabel('Roteiro da cena');
  await s.fill('[fundo fundo]\nOlá, jogador.\n? Seguir -> ?\nFim da história.\n[fim]');
  await s.press('Control+Home');
}

test('exportar HTML único: o arquivo roda sozinho, com menu e escolhas', async ({ page, context }) => {
  await story(page, 'exp1');
  await page.getByRole('button', { name: '⇩ Exportar' }).click();
  const dlg = page.getByRole('dialog', { name: 'Exportar jogo' });
  await expect(dlg).toContainText('KB');
  await expect(dlg.getByRole('note')).toContainText('1 pendência');
  await dlg.getByRole('button', { name: /HTML único/ }).click();
  await dlg.getByRole('button', { name: 'Salvar arquivo' }).click();
  await expect(page.getByRole('status').last()).toContainText('exportado.html');

  const html = await readText(page, ['exportado.html']);
  expect(html.length).toBeLessThan(300_000); // jogo leve
  expect(html).toContain('data:image/png;base64,');
  const game = await context.newPage();
  await game.setContent(html);
  await expect(game.getByRole('heading', { name: 'exp1' })).toBeVisible();
  await game.getByRole('button', { name: 'Nova partida' }).click();
  await expect(game.locator('.pq-box')).toContainText('Olá, jogador.');
  await game.keyboard.press('Space');
  await game.keyboard.press('1');
  await expect(game.locator('.pq-box')).toContainText('Fim da história.');
});

test('exportar em pasta: index.html e mídia; não deixa usar a pasta do projeto', async ({ page }) => {
  await story(page, 'exp2');
  await page.getByRole('button', { name: '⇩ Exportar' }).click();
  const dlg = page.getByRole('dialog', { name: 'Exportar jogo' });
  await dlg.getByRole('button', { name: /^Pasta/ }).click();
  await dlg.getByRole('button', { name: 'Escolher pasta e exportar' }).click();
  await expect(page.getByRole('alert').last()).toContainText('pasta é de um projeto');

  await useFolder(page, 'jogo-exp2', { 'velho.txt': 'x' });
  await dlg.getByRole('button', { name: 'Escolher pasta e exportar' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Substituir' }).click();
  await expect(dlg).toBeHidden();
  expect(await readText(page, ['jogo-exp2', 'index.html'])).toContain('Olá, jogador.');
  expect((await readText(page, ['jogo-exp2', 'media', 'fundo.png'])).length).toBeGreaterThan(10);
  expect(await readText(page, ['jogo-exp2', 'index.html'])).toContain('media/fundo.png');
});

test('exportar .zip: arquivo compactado com index.html e a mídia', async ({ page }) => {
  await story(page, 'exp3');
  await page.getByRole('button', { name: '⇩ Exportar' }).click();
  const dlg = page.getByRole('dialog', { name: 'Exportar jogo' });
  await expect(dlg.getByRole('button', { name: /^\.zip/ })).toHaveAttribute('aria-pressed', 'true');
  await dlg.getByRole('button', { name: 'Salvar arquivo' }).click();
  await expect(page.getByRole('status').last()).toContainText('exportado.zip');
  const info = await page.evaluate(async () => {
    const f = await (await (await navigator.storage.getDirectory()).getFileHandle('exportado.zip')).getFile();
    const b = new Uint8Array(await f.arrayBuffer());
    return { sig: [...b.slice(0, 4)], text: new TextDecoder('latin1').decode(b) };
  });
  expect(info.sig).toEqual([0x50, 0x4b, 3, 4]);
  expect(info.text).toContain('index.html');
  expect(info.text).toContain('media/fundo.png');
});
