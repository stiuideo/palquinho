import { expect, test } from 'vitest';
import {
  addAsset, addCharacter, addExpression, characterNameProblem, characterUsage, deleteCharacter,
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

test('uso e exclusão: os comandos do personagem saem, a narração fica', () => {
  const { p, id } = base();
  expect(characterUsage(p, id)).toEqual([p.start]);
  const q = deleteCharacter(p, id);
  expect(q.characters).toEqual([]);
  expect(q.scenes[0]!.commands.map((c) => c.id)).toEqual(['c']);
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
