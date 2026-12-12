import { expect, test } from 'vitest';
import {
  addCommand, commandProblem, deleteCommand, duplicateCommand, moveCommand, sceneProblemCount, updateCommand,
} from '../src/shared/commands';
import { addAsset, addCharacter, updateCharacter } from '../src/shared/characters';
import { createBlankProject } from '../src/shared/util';

function proj() {
  const r = addCharacter(createBlankProject('T'));
  return { p: updateCharacter(r.project, r.id, { name: 'Ana' }), ch: r.id };
}

test('adicionar usa o primeiro personagem; mover, duplicar e excluir mantêm a ordem certa', () => {
  const { p, ch } = proj();
  const s = p.start;
  const a = addCommand(p, s, 'show');
  expect(a.project.scenes[0]!.commands[0]).toMatchObject({ t: 'show', char: ch, expression: 'normal', x: 50 });
  const b = addCommand(a.project, s, 'say');
  const c = addCommand(b.project, s, 'end');
  const ids = (q: typeof c.project) => q.scenes[0]!.commands.map((x) => x.t);
  expect(ids(c.project)).toEqual(['show', 'say', 'end']);
  expect(ids(moveCommand(c.project, s, c.id, -1))).toEqual(['show', 'end', 'say']);
  expect(moveCommand(c.project, s, a.id, -1)).toBe(c.project); // já é o primeiro
  expect(moveCommand(c.project, s, c.id, 1)).toBe(c.project); // já é o último
  const d = duplicateCommand(c.project, s, b.id);
  expect(ids(d.project)).toEqual(['show', 'say', 'say', 'end']);
  expect(d.project.scenes[0]!.commands[2]!.id).toBe(d.id);
  expect(d.id).not.toBe(b.id);
  expect(ids(deleteCommand(d.project, s, d.id))).toEqual(['show', 'say', 'end']);
});

test('alterar um comando não troca o tipo nem o id e não mexe nos outros', () => {
  const { p } = proj();
  const a = addCommand(p, p.start, 'say');
  const q = updateCommand(a.project, p.start, a.id, { who: '', t: 'end', id: 'x' });
  expect(q.scenes[0]!.commands[0]).toMatchObject({ id: a.id, t: 'say', who: '' });
  expect(updateCommand(a.project, p.start, 'nada', { who: null })).toBe(a.project);
});

test('pendências: o que falta escolher em cada comando', () => {
  const { p, ch } = proj();
  const as = addAsset(p, 'image', 'Fundo', 'fundo.png');
  const au = addAsset(as.project, 'audio', 'Tema', 'tema.mp3');
  const q = au.project;
  const get = (t: Parameters<typeof addCommand>[2], patch: Record<string, unknown> = {}) => {
    const r = addCommand(q, q.start, t);
    const z = updateCommand(r.project, q.start, r.id, patch);
    return commandProblem(z, z.scenes[0]!.commands[0]!);
  };
  expect(get('say')).toBeNull(); // narração
  expect(get('say', { who: '' })).toMatch(/quem fala/);
  expect(get('say', { who: ch })).toBeNull();
  expect(get('show')).toBeNull();
  expect(get('show', { char: '' })).toMatch(/personagem/);
  expect(get('expr', { expression: 'sumiu' })).toMatch(/expressão/);
  expect(get('hide', { char: '' })).toMatch(/personagem/);
  expect(get('bg')).toMatch(/fundo/);
  expect(get('bg', { asset: as.id })).toBeNull();
  expect(get('music')).toMatch(/áudio/);
  expect(get('music', { action: 'stop' })).toBeNull();
  expect(get('music', { asset: au.id })).toBeNull();
  expect(get('sfx')).toMatch(/áudio/);
  expect(get('goto')).toMatch(/cena/);
  expect(get('goto', { scene: q.start })).toBeNull();
  expect(get('fx')).toBeNull();

  const r = addCommand(q, q.start, 'bg');
  expect(sceneProblemCount(r.project, q.start)).toBe(1);
});
