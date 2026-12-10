import { test, type Page } from '@playwright/test';

// O seletor de pastas do sistema não dá para clicar num teste automático.
// Então trocamos por uma pasta de verdade no armazenamento privado do navegador
// (OPFS): o código de gravar e ler é exatamente o mesmo.
export function usePickerStub() {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.showDirectoryPicker = async () => {
        const root = await navigator.storage.getDirectory();
        return root.getDirectoryHandle(localStorage.getItem('e2e-folder') ?? 'pasta', { create: true });
      };
    });
  });
}

/** Faz o próximo "escolher pasta" devolver `name`, já com os arquivos dados. */
export async function useFolder(page: Page, name: string, files: Record<string, string> = {}) {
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

export async function readProjectFile(page: Page, folder: string) {
  const text = await page.evaluate(async (folder) => {
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(folder);
    return (await (await dir.getFileHandle('project.json')).getFile()).text();
  }, folder);
  return JSON.parse(text);
}

/** Abre o editor com um projeto novo, criado na pasta `name`. */
export async function newProject(page: Page, name: string) {
  await page.goto('/');
  await useFolder(page, name);
  await page.getByRole('button', { name: 'Novo projeto…' }).click();
  await page.getByTestId('project-name').waitFor();
}

export const node = (page: Page, name: string) => page.getByRole('button', { name: `Cena ${name}`, exact: true });
