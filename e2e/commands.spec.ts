import { expect, test, type Page } from '@playwright/test';
import { newProject, readProjectFile, usePickerStub } from './helpers';

usePickerStub();

const save = async (page: Page) => {
  await page.keyboard.press('Control+s');
  await expect(page.getByTestId('save-state')).toHaveText('salvo');
};
const tab = (page: Page, name: string) => page.getByRole('navigation', { name: 'Seções' }).getByRole('button', { name });
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const attach = (page: Page, label: string, name: string, type: string, base64: string) =>
  page.getByLabel(label, { exact: true }).evaluate((el, f) => {
    const bytes = Uint8Array.from(atob(f.base64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], f.name, { type: f.type }));
    (el as HTMLInputElement).files = dt.files;
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, { name, type, base64 });

const add = async (page: Page, type: string) => {
  // No modo foco o painel do mapa continua montado (escondido): vale o último.
  await page.getByLabel('Tipo de comando').last().selectOption({ label: type });
  await page.getByRole('button', { name: 'Adicionar' }).last().click();
};
const cards = (page: Page) => page.locator('[data-cmd]');

test('montar uma cena em blocos: adicionar, preencher, mover, duplicar, excluir e salvar', async ({ page }) => {
  await newProject(page, 'blocos');
  await expect(page.getByText('Esta cena ainda não tem comandos')).toBeVisible();

  // Um personagem para os seletores.
  await tab(page, 'Elenco').click();
  await page.getByRole('button', { name: '+ Criar o primeiro personagem' }).click();
  await page.locator('#char-name').fill('Ana');
  await tab(page, 'Mapa').click();

  await add(page, 'Trocar fundo');
  await expect(page.getByText('1 pendência')).toBeVisible();
  await expect(page.getByRole('note')).toContainText('Escolha a imagem do fundo.');
  await attach(page, 'Arquivo para Imagem do fundo', 'sala de aula.png', 'image/png', PNG);
  await expect(page.getByText('pendência')).toHaveCount(0);

  await add(page, 'Mostrar personagem');
  await expect(cards(page).nth(1).getByLabel('Personagem', { exact: true })).toHaveValue(/.+/); // já vem com a Ana
  await add(page, 'Fala / narração');
  await cards(page).nth(2).getByLabel('Texto', { exact: true }).fill('Você chegou!');
  await cards(page).nth(2).getByLabel('Quem fala', { exact: true }).selectOption({ label: 'Ana' });

  await add(page, 'Música');
  await expect(page.getByRole('note')).toContainText('Escolha o arquivo de áudio.');
  await attach(page, 'Arquivo para Música', 'tema suave.mp3', 'audio/mpeg', btoa('ID3'));
  await expect(page.getByRole('button', { name: 'Ouvir Música' })).toBeVisible();
  await add(page, 'Fim do jogo');

  // Arquivo de tipo errado é recusado.
  await attach(page, 'Arquivo para Música', 'x.png', 'image/png', PNG);
  await expect(page.getByRole('alert').filter({ hasText: 'MP3, OGG ou WAV' })).toBeVisible();

  // Mover, duplicar e excluir (com confirmação).
  await page.getByRole('button', { name: 'Mover Fim do jogo 5 para cima' }).click();
  await expect(cards(page).nth(3)).toHaveAttribute('data-cmd', 'end');
  await page.getByRole('button', { name: 'Duplicar Fala / narração 3' }).click();
  await expect(cards(page)).toHaveCount(6);
  await expect(cards(page).nth(3).getByLabel('Texto', { exact: true })).toHaveValue('Você chegou!');
  await page.getByRole('button', { name: 'Excluir Fala / narração 4' }).click();
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(cards(page)).toHaveCount(6);
  await page.getByRole('button', { name: 'Excluir Fala / narração 4' }).click();
  await page.getByRole('button', { name: 'Excluir', exact: true }).click();
  await expect(cards(page)).toHaveCount(5);

  await save(page);
  const p = await readProjectFile(page, 'blocos');
  const cmds = p.scenes[0].commands;
  expect(cmds.map((c: { t: string }) => c.t)).toEqual(['bg', 'show', 'say', 'end', 'music']);
  expect(cmds[2]).toMatchObject({ who: p.characters[0].id, text: { 'pt-BR': 'Você chegou!' } });
  expect(cmds[0].asset).toBe(p.assets.find((a: { kind: string }) => a.kind === 'image').id);
  expect(p.assets.map((a: { kind: string }) => a.kind).sort()).toEqual(['audio', 'image']);

  // Reabrir mostra a mesma cena.
  await page.reload();
  await page.getByRole('button', { name: 'Abrir projeto…' }).click();
  await page.getByTestId('save-state').waitFor();
  await expect(cards(page)).toHaveCount(5);
  // Ao abrir a cena, os comandos vêm recolhidos, com o resumo.
  await expect(page.getByTestId('cmd-summary')).toHaveCount(5);
  await expect(cards(page).nth(2).getByTestId('cmd-summary')).toHaveText('Ana: Você chegou!');
  await page.getByRole('button', { name: 'Expandir Fala / narração 3' }).click();
  await expect(cards(page).nth(2).getByLabel('Texto', { exact: true })).toHaveValue('Você chegou!');
});

test('falas sem personagem mostram a pendência', async ({ page }) => {
  await newProject(page, 'pendencia');
  await page.evaluate(async () => {
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('pendencia');
    const f = await dir.getFileHandle('project.json');
    const p = JSON.parse(await (await f.getFile()).text());
    p.scenes[0].commands = [{ id: 'a', t: 'say', who: '', text: { 'pt-BR': 'oi' } }];
    const w = await f.createWritable();
    await w.write(JSON.stringify(p));
    await w.close();
  });
  await page.reload();
  await page.getByRole('button', { name: 'Abrir projeto…' }).click();
  await page.getByTestId('save-state').waitFor();
  await expect(cards(page).first().getByTestId('cmd-summary')).toContainText('sem personagem');
  await page.getByRole('button', { name: 'Expandir Fala / narração 1' }).click();
  await expect(page.getByRole('note')).toContainText('Escolha quem fala.');
  await cards(page).first().getByLabel('Quem fala', { exact: true }).selectOption({ label: 'Narrador' });
  await expect(page.getByRole('note')).toHaveCount(0);
});

test('lógica: definir variável, condição e escolha com condição e alterações', async ({ page }) => {
  await newProject(page, 'logica');
  await tab(page, 'Variáveis').click();
  await page.getByRole('button', { name: '+ Criar a primeira variável' }).click();
  await page.locator('#var-name').fill('afinidade');
  await page.getByRole('button', { name: '+ Variável' }).click();
  await page.locator('#var-name').fill('inventario');
  await page.getByLabel('Tipo', { exact: true }).selectOption('list');
  await tab(page, 'Mapa').click();
  await page.getByRole('button', { name: '+ Cena' }).click();
  await page.getByRole('button', { name: 'Cena Início', exact: true }).click();

  // Definir variável: afinidade soma 1.
  await add(page, 'Definir variável');
  const set = cards(page).nth(0);
  await set.getByLabel('Operação', { exact: true }).selectOption({ label: 'soma' });
  await set.getByLabel('Valor', { exact: true }).fill('1');

  // Escolha com duas opções; a 2ª só aparece com a condição e altera o inventário.
  await add(page, 'Escolha');
  const ch = cards(page).nth(1);
  await expect(page.getByRole('note')).toContainText('opção 1 está sem texto');
  await ch.getByLabel('Texto da opção 1').fill('Ajudar');
  await ch.getByLabel('Destino da opção 1').selectOption({ label: 'Nova cena 1' });
  await ch.getByRole('button', { name: '+ opção' }).click();
  await ch.getByLabel('Texto da opção 2').fill('Ir embora');
  await ch.getByLabel('Destino da opção 2').selectOption({ label: 'Nova cena 1' });
  const opt2 = ch.locator('[data-option="2"]');
  await opt2.getByRole('button', { name: '+ só aparece se…' }).click();
  await opt2.getByLabel('Valor da regra').fill('3');
  await opt2.getByLabel('Comparação').selectOption({ label: 'maior ou igual a' });
  await opt2.getByRole('button', { name: '+ alteração ao escolher' }).click();
  await opt2.getByLabel('Variável', { exact: true }).selectOption({ label: 'inventario' });
  await opt2.getByLabel('Valor', { exact: true }).selectOption('__novo');
  await opt2.getByLabel('Novo item (Valor)').fill('chave');
  await opt2.getByLabel('Novo item (Valor)').press('Enter');
  await expect(page.getByRole('note')).toHaveCount(0);

  // Condição se/senão, com um grupo "ou" e a descrição em palavras.
  await add(page, 'Condição (se/senão)');
  const iff = cards(page).nth(2);
  await expect(iff.getByRole('note')).toContainText('cena do “se”');
  await iff.getByRole('button', { name: '+ grupo' }).click();
  await iff.getByLabel('Combinar regras').nth(1).selectOption('any');
  await iff.getByLabel('Se valer, vai para').selectOption({ label: 'Nova cena 1' });
  await iff.getByRole('button', { name: '+ senão vai para…' }).click();
  await iff.getByLabel('Senão, vai para').selectOption({ label: 'Início' });
  await expect(iff.locator('.cmd-words')).toContainText('afinidade == 0 e afinidade == 0');
  await expect(page.getByRole('note')).toHaveCount(0);

  await save(page);
  const p = await readProjectFile(page, 'logica');
  const [a, b, c] = p.scenes[0].commands;
  const [va, vi] = p.variables;
  expect(a).toMatchObject({ t: 'set', assign: { var: va.id, op: '+=', value: 1 } });
  expect(b.options[0]).toMatchObject({ goto: p.scenes[1].id });
  expect(b.options[1]).toMatchObject({
    if: { all: [{ var: va.id, op: '>=', value: 3 }] },
    set: [{ var: vi.id, op: '+=', value: 'chave' }],
  });
  expect(c).toMatchObject({ t: 'if', then: p.scenes[1].id, else: p.start, cond: { all: [{ var: va.id }, { any: [{ var: va.id }] }] } });
});

test('prévia do palco acompanha os comandos e o modo foco usa a mesma cena', async ({ page }) => {
  await newProject(page, 'palco');
  await tab(page, 'Elenco').click();
  await page.getByRole('button', { name: '+ Criar o primeiro personagem' }).click();
  await page.locator('#char-name').fill('Ana');
  await tab(page, 'Mapa').click();
  const stage = page.getByTestId('stage');
  await expect(stage).toContainText('Palco vazio');

  await add(page, 'Mostrar personagem');
  await expect(stage.locator('[data-char="Ana"]')).toBeVisible();
  await add(page, 'Fala / narração');
  await cards(page).nth(1).getByLabel('Texto', { exact: true }).fill('Olá, mundo!');
  await cards(page).nth(1).getByLabel('Quem fala', { exact: true }).selectOption({ label: 'Ana' });
  await expect(stage.locator('.stage-box')).toContainText('Ana');
  await expect(stage.locator('.stage-box')).toContainText('Olá, mundo!');
  await expect(page.getByTestId('stage-step')).toHaveText('Palco após o comando 2 de 2');

  // Voltar um passo: a fala some, a personagem continua.
  await page.getByRole('button', { name: 'Comando anterior' }).click();
  await expect(stage.locator('.stage-box')).toHaveCount(0);
  await expect(stage.locator('[data-char="Ana"]')).toBeVisible();
  // Outro passo para trás: palco antes de tudo; clicar num card volta para ele.
  await page.getByRole('button', { name: 'Comando anterior' }).click();
  await expect(stage.locator('[data-char="Ana"]')).toHaveCount(0);
  await cards(page).nth(1).click();
  await expect(stage.locator('.stage-box')).toContainText('Olá, mundo!');

  // Modo foco: o mapa some, a cena continua igual, e Esc volta.
  await page.getByRole('button', { name: 'Modo foco' }).click();
  const focus = page.getByRole('region', { name: 'Modo foco' });
  await expect(focus).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cena Início', exact: true })).toBeHidden();
  await expect(focus.locator('[data-cmd]')).toHaveCount(2);
  await expect(focus.getByTestId('stage').locator('.stage-box')).toContainText('Olá, mundo!');
  await focus.getByLabel('Nome da cena').fill('Chegada');
  await add(page, 'Fim do jogo');
  await expect(focus.locator('[data-cmd]')).toHaveCount(3);
  await page.keyboard.press('Escape');
  await expect(focus).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Cena Chegada', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Modo foco' }).click();
  await focus.getByRole('button', { name: '← Sair do foco' }).click();
  await expect(focus).toHaveCount(0);
});

test('cards recolhem e expandem; resumo aparece recolhido', async ({ page }) => {
  await newProject(page, 'recolher');
  await add(page, 'Fala / narração');
  await cards(page).first().getByLabel('Texto', { exact: true }).fill('Bom dia!');
  await add(page, 'Fim do jogo');
  await expect(cards(page).first().getByLabel('Texto', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Recolher Fala / narração 1' }).click();
  await expect(cards(page).first().getByLabel('Texto', { exact: true })).toHaveCount(0);
  await expect(cards(page).first().getByTestId('cmd-summary')).toHaveText('Narrador: Bom dia!');
  await page.getByRole('button', { name: 'Expandir Fala / narração 1' }).click();
  await expect(cards(page).first().getByLabel('Texto', { exact: true })).toHaveValue('Bom dia!');

  await page.getByRole('button', { name: 'Recolher todos' }).click();
  await expect(page.getByTestId('cmd-summary')).toHaveCount(2);
  await page.getByRole('button', { name: 'Expandir todos' }).click();
  await expect(page.getByTestId('cmd-summary')).toHaveCount(0);
});

test('variável do tipo lista: escolhe os itens cadastrados ou cria um novo', async ({ page }) => {
  await newProject(page, 'itens');
  await tab(page, 'Variáveis').click();
  await page.getByRole('button', { name: '+ Criar a primeira variável' }).click();
  await page.locator('#var-name').fill('inventario');
  await page.getByLabel('Tipo', { exact: true }).selectOption('list');
  for (const it of ['chave', 'mapa']) {
    await page.getByLabel('Novo item', { exact: true }).fill(it);
    await page.getByRole('button', { name: '+ item' }).click();
  }
  await tab(page, 'Mapa').click();

  await add(page, 'Definir variável');
  const set = cards(page).first();
  await expect(set.getByLabel('Operação', { exact: true })).toHaveValue('+=');
  const item = set.getByLabel('Valor', { exact: true });
  await expect(item.locator('option')).toHaveText(['— item —', 'chave', 'mapa', 'Novo item…']);
  await item.selectOption('mapa');
  await expect(item).toHaveValue('mapa');

  // Item novo: digita e passa a existir na lista de escolhas.
  await item.selectOption('__novo');
  await set.getByLabel('Novo item (Valor)').fill('lanterna');
  await set.getByLabel('Novo item (Valor)').press('Enter');
  await expect(set.getByLabel('Valor', { exact: true })).toHaveValue('lanterna');
  await expect(set.getByLabel('Valor', { exact: true }).locator('option')).toHaveText(['chave', 'mapa', 'lanterna', 'Novo item…']);

  await save(page);
  const p = await readProjectFile(page, 'itens');
  expect(p.scenes[0].commands[0].assign).toMatchObject({ op: '+=', value: 'lanterna' });
});

test('ao abrir outra cena os comandos dela vêm recolhidos; os novos nascem expandidos', async ({ page }) => {
  await newProject(page, 'abrir');
  await add(page, 'Fim do jogo');
  await page.getByRole('button', { name: '+ Cena' }).click();
  await page.getByRole('button', { name: 'Cena Nova cena 1', exact: true }).click();
  await add(page, 'Fala / narração');
  await expect(cards(page).first().getByLabel('Texto', { exact: true })).toBeVisible(); // novo: expandido
  await page.getByRole('button', { name: 'Cena Início', exact: true }).click();
  await expect(page.getByTestId('cmd-summary')).toHaveCount(1); // Início: recolhido
  await page.getByRole('button', { name: 'Cena Nova cena 1', exact: true }).click();
  await expect(page.getByTestId('cmd-summary')).toHaveCount(1); // volta recolhido
});
