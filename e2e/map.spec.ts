import { expect, test, type Page } from '@playwright/test';
import { newProject, node, readProjectFile, useFolder, usePickerStub } from './helpers';

usePickerStub();

const box = async (page: Page, name: string) => (await node(page, name).boundingBox())!;
const zoom = (page: Page) => page.getByTestId('zoom');

test('arrastar uma cena muda a posição salva', async ({ page }) => {
  await newProject(page, 'arrastar');
  const before = (await readProjectFile(page, 'arrastar')).scenes[0];
  const b = await box(page, 'Início');
  await page.mouse.move(b.x + 40, b.y + 20);
  await page.mouse.down();
  await page.mouse.move(b.x + 140, b.y + 80, { steps: 8 });
  await page.mouse.up();
  await page.keyboard.press('Control+s');
  await expect(page.getByTestId('save-state')).toHaveText('salvo');
  const after = (await readProjectFile(page, 'arrastar')).scenes[0];
  expect(after.x - before.x).toBe(100);
  expect(after.y - before.y).toBe(60);
});

test('clique trêmulo seleciona sem mover', async ({ page }) => {
  await newProject(page, 'clique');
  await page.getByRole('button', { name: '+ Cena' }).click();
  await expect(page.getByLabel('Nome da cena')).toHaveValue('Nova cena 1');
  const b = await box(page, 'Início');
  await page.mouse.move(b.x + 40, b.y + 20);
  await page.mouse.down();
  await page.mouse.move(b.x + 41, b.y + 21);
  await page.mouse.up();
  await expect(page.getByLabel('Nome da cena')).toHaveValue('Início');
  expect(await box(page, 'Início')).toEqual(b);

  // Clicar no vazio tira a seleção.
  await page.mouse.click(b.x + 20, b.y + 300);
  await expect(page.getByText('Selecione uma cena no mapa')).toBeVisible();
});

test('zoom pelos botões, pela roda e ajustar à tela', async ({ page }) => {
  await newProject(page, 'zoom');
  await expect(zoom(page)).toHaveText('100%');
  await page.getByRole('button', { name: 'Aumentar zoom' }).click();
  await expect(zoom(page)).toHaveText('120%');
  await zoom(page).click();
  await expect(zoom(page)).toHaveText('100%');

  const b = await box(page, 'Início');
  await page.mouse.move(b.x + 50, b.y + 20);
  for (let i = 0; i < 20; i++) await page.mouse.wheel(0, 100);
  await expect(zoom(page)).toHaveText('30%'); // limite mínimo
  // O ponto debaixo do ponteiro fica parado: a borda da cena chega mais perto dele.
  const b2 = await box(page, 'Início');
  expect(Math.abs(b.x + 50 - b2.x - 50 * 0.3)).toBeLessThan(3);

  await page.getByRole('button', { name: 'Ajustar à tela' }).click();
  await expect(zoom(page)).toHaveText('100%');
});

test('botão do meio arrasta o quadro', async ({ page }) => {
  await newProject(page, 'pan');
  const b = await box(page, 'Início');
  await page.mouse.move(b.x + 300, b.y + 300);
  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(b.x + 380, b.y + 340, { steps: 5 });
  await page.mouse.up({ button: 'middle' });
  const b2 = await box(page, 'Início');
  expect(Math.round(b2.x - b.x)).toBe(80);
  expect(Math.round(b2.y - b.y)).toBe(40);
  await expect(page.getByTestId('save-state')).toHaveText('salvo'); // mexer no quadro não altera o projeto
});

test('excluir cena pede confirmação; a inicial não pode ser excluída', async ({ page }) => {
  await newProject(page, 'excluir');
  await expect(page.getByRole('button', { name: 'Excluir cena' })).toBeDisabled();
  await page.getByRole('button', { name: '+ Cena' }).click();
  await page.getByRole('button', { name: 'Excluir cena' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancelar' }).click();
  await expect(node(page, 'Nova cena 1')).toBeVisible();

  await page.getByRole('button', { name: 'Excluir cena' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Excluir' }).click();
  await expect(node(page, 'Nova cena 1')).toHaveCount(0);
  await expect(page.getByRole('status')).toHaveText('Cena excluída.');
});

test('mapa com 50 cenas continua fluido ao arrastar e dar zoom', async ({ page }) => {
  const scenes = Array.from({ length: 50 }, (_, i) => ({
    id: 's' + i, name: `Cena ${i + 1}`, x: (i % 10) * 230, y: Math.floor(i / 10) * 110, color: '#8DB596',
    commands: Array.from({ length: 20 }, (_, k) => ({ id: `c${i}_${k}`, t: 'say', who: null, text: { 'pt-BR': 'Fala ' + k } }))
      .concat([{ id: `g${i}`, t: 'goto', scene: 's' + ((i + 1) % 50) } as never]),
  }));
  await page.goto('/');
  await useFolder(page, 'grande', { 'project.json': JSON.stringify({ format: 'palquinho', version: 1, start: 's0', scenes }) });
  await page.getByRole('button', { name: 'Abrir projeto…' }).click();
  await expect(page.getByRole('button', { name: /^Cena Cena/ })).toHaveCount(50);

  // Mede tarefas longas (> 50 ms) do navegador enquanto mexemos no mapa.
  await page.evaluate(() => {
    (window as unknown as { longest: number }).longest = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        const w = window as unknown as { longest: number };
        w.longest = Math.max(w.longest, e.duration);
      }
    }).observe({ type: 'longtask' });
  });
  const b = await box(page, 'Cena 1');
  await page.mouse.move(b.x + 40, b.y + 20);
  await page.mouse.down();
  await page.mouse.move(b.x + 400, b.y + 300, { steps: 60 });
  await page.mouse.up();
  for (let i = 0; i < 15; i++) await page.mouse.wheel(0, -60);
  const longest = await page.evaluate(() => (window as unknown as { longest: number }).longest);
  console.log(`tarefa mais longa: ${Math.round(longest)} ms`);
  expect(longest).toBeLessThan(100);
});
