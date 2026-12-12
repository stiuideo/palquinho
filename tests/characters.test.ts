import { expect, test } from 'vitest';
import {
  addAsset, addCharacter, addImportedSprite, characterUseCount, addExpression, characterNameProblem, characterUsage, deleteCharacter,
  removeExpression, renameExpression, setExpressionAsset, uniqueMediaName, updateCharacter,
} from '../src/shared/characters';
import { createBlankProject } from '../src/shared/util';

function base() {
  const r = addCharacter(createBlankProject('T'));
  let p = updateCharacter(r.project, r.id, { name: 'Ana' });
  p = addExpression(p, r.id);
  p = renameExpression(p, r.id, 1, 'sorrindo');
  p.scenes[0]!.commands = [
    { id: 'a', t: 'say', who: r.id, text: { 'pt-BR': 'oi' } },
    { id: 'b', t: 'show', char: r.id, expression: 'sorrindo', x: 50, y: 0, scale: 1 },
    { id: 'c', t: 'say', who: null, text: { 'pt-BR': 'narra' } },
  ];
  return { p, id: r.id };
}

test('personagem novo tem a expressão "normal"; nomes inválidos ou repetidos são recusados', () => {
  const { p, id } = base();
  expect(p.characters[0]!.sprites.map((s) => s.expression)).toEqual(['normal', 'sorrindo']);
  expect(characterNameProblem(p, 'ana')).toMatch(/Já existe/);
  expect(characterNameProblem(p, 'Ana', id)).toBeNull();
  expect(characterNameProblem(p, 'A: B')).toMatch(/caracteres/);
  expect(characterNameProblem(p, '  ')).toMatch(/nome/);
  expect(updateCharacter(p, id, { name: 'X(1)' })).toBe(p);
});

test('renomear expressão atualiza os comandos; nomes repetidos ou com vírgula são recusados', () => {
  const { p, id } = base();
  expect(renameExpression(p, id, 0, 'Sorrindo')).toBe(p);
  expect(renameExpression(p, id, 0, 'a, b')).toBe(p);
  const q = renameExpression(p, id, 1, 'feliz');
  expect(q.scenes[0]!.commands[1]).toMatchObject({ expression: 'feliz' });
});

test('remover expressão deixa os comandos com a expressão vazia', () => {
  const { p, id } = base();
  const q = removeExpression(p, id, 1);
  expect(q.characters[0]!.sprites).toHaveLength(1);
  expect(q.scenes[0]!.commands[1]).toMatchObject({ expression: '' });
});

test('uso e exclusão apagando: os comandos do personagem saem, a narração fica', () => {
  const { p, id } = base();
  expect(characterUsage(p, id)).toEqual([p.start]);
  expect(characterUseCount(p, id)).toBe(2);
  const q = deleteCharacter(p, id, 'remove');
  expect(q.characters).toEqual([]);
  expect(q.scenes[0]!.commands.map((c) => c.id)).toEqual(['c']);
});

test('exclusão mantendo: falas e comandos ficam sem personagem (a escolher), a narração fica', () => {
  const { p, id } = base();
  const q = deleteCharacter(p, id, 'keep');
  expect(q.characters).toEqual([]);
  expect(q.scenes[0]!.commands).toMatchObject([
    { id: 'a', t: 'say', who: '', text: { 'pt-BR': 'oi' } },
    { id: 'b', t: 'show', char: '' },
    { id: 'c', t: 'say', who: null },
  ]);
});

test('imagem importada pelo retrato vira expressão: preenche a vazia ou cria uma nova', () => {
  const { p, id } = base();
  const a1 = addAsset(p, 'image', 'Ana: Feliz', 'ana-feliz.png');
  const q = addImportedSprite(a1.project, id, a1.id); // "normal" ainda não tem imagem
  expect(q.characters[0]!.sprites.map((s) => [s.expression, s.asset])).toEqual([['normal', a1.id], ['sorrindo', null]]);
  const a2 = addAsset(q, 'image', 'Ana: Feliz', 'ana-feliz-2.png');
  let r = addImportedSprite(a2.project, id, a2.id); // preenche "sorrindo" (vazia)
  const a3 = addAsset(r, 'image', 'Ana: Feliz', 'ana-feliz-3.png');
  r = addImportedSprite(a3.project, id, a3.id); // nenhuma vazia: cria nova, nome limpo
  expect(r.characters[0]!.sprites.at(-1)).toEqual({ expression: 'Ana Feliz', asset: a3.id });
  expect(addImportedSprite(r, id, a3.id)).toBe(r); // mesma imagem não duplica
});

test('mídias: nomes de arquivo seguros e sem repetir', () => {
  expect(uniqueMediaName('Ana Feliz!.PNG', [])).toBe('ana-feliz.png');
  expect(uniqueMediaName('Ana Feliz!.PNG', ['ana-feliz.png', 'ana-feliz-2.png'])).toBe('ana-feliz-3.png');
  expect(uniqueMediaName('ação.webp', [])).toBe('acao.webp');
  expect(uniqueMediaName('???.jpg', [])).toBe('arquivo.jpg');
  const r = addAsset(createBlankProject('T'), 'image', 'Ana', 'ana.png');
  expect(r.project.assets).toMatchObject([{ kind: 'image', file: 'ana.png' }]);
  const { p, id } = base();
  const s = setExpressionAsset(p, id, 0, 'a1');
  expect(s.characters[0]!.sprites[0]!.asset).toBe('a1');
});

test('fala sem personagem sobrevive a salvar e abrir', async () => {
  const { parseProject, serializeProject } = await import('../src/shared/project-file');
  const { p, id } = base();
  const q = parseProject(serializeProject(deleteCharacter(p, id, 'keep')));
  expect(q.scenes[0]!.commands[0]).toMatchObject({ t: 'say', who: '' });
  expect(q.scenes[0]!.commands[2]).toMatchObject({ t: 'say', who: null });
});
