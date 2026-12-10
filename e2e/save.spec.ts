import { expect, test, type Page } from '@playwright/test';

// O seletor de pastas do sistema não dá para clicar num teste automático.
// Então trocamos por uma pasta de verdade no armazenamento privado do navegador
// (OPFS): o código de gravar e ler é exatamente o mesmo.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.showDirectoryPicker = async () => {
      const root = await navigator.storage.getDirectory();
      return root.getDirectoryHandle(localStorage.getItem('e2e-folder') ?? 'pasta', { create: true });
    };
  });
});

async function useFolder(page: Page, name: string, files: Record<string, string> = {}) {
  await page.evaluate(async ({ name, files }) => {
    localStorage.setItem('e2e-folder', name);
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(name, { create: true });
    for (const [file, text] of Object.entries(files)) {
      const w = await (await dir.getFileHandle(file, { create: true })).createWritable();
      await w.write(text);
      await w.close();
    }
  }, { name, files });
}

const readFile = (page: Page, folder: string, file: string) =>
  page.evaluate(async ({ folder, file }) => {
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(folder);
    return (await (await dir.getFileHandle(file)).getFile()).text();
  }, { folder, file });

test('criar, editar, salvar e reabrir um projeto', async ({ page }) => {
  await page.goto('/');
  await useFolder(page, 'festa');

  await page.getByLabel('Nome do projeto novo').fill('Festa Junina');
  await page.getByRole('button', { name: 'Novo projeto…' }).click();
  await expect(page.getByTestId('project-name')).toHaveText('Festa Junina');
  await expect(page.getByTestId('save-state')).toHaveText('Salvo');

  await page.getByRole('button', { name: '+ Cena' }).click();
  await page.getByLabel('Nome da cena Cena 2').fill('Pátio');
  await expect(page.getByTestId('save-state')).toHaveText('Alterações não salvas');

  await page.keyboard.press('Control+s');
  await expect(page.getByTestId('save-state')).toHaveText('Salvo');

  const saved = JSON.parse(await readFile(page, 'festa', 'project.json'));
  expect(saved.name).toBe('Festa Junina');
  expect(saved.scenes.map((s: { name: string }) => s.name)).toEqual(['Início', 'Pátio']);

  await page.reload();
  await page.getByRole('button', { name: 'Abrir…' }).click();
  await expect(page.getByTestId('project-name')).toHaveText('Festa Junina');
  await expect(page.getByLabel('Nome da cena Pátio')).toBeVisible();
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
  await page.getByRole('button', { name: 'Abrir…' }).click();
  await expect(page.getByRole('alert')).toContainText('não tem um project.json');

  await useFolder(page, 'estragada', { 'project.json': '{ "format": "palq' });
  await page.getByRole('button', { name: 'Abrir…' }).click();
  await expect(page.getByRole('alert')).toContainText('corrompido');
});
