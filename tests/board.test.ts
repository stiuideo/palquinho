import { expect, test } from 'vitest';
import { addNote, addZone, deleteNote, deleteZone, updateNote, updateZone, ZONE_MIN_W } from '../src/shared/board';
import { addGotoLink, linkPairs, removeLink } from '../src/shared/scenes';
import type { Project } from '../src/shared/types';
import { createBlankProject } from '../src/shared/util';

function twoScenes(): Project {
  const p = createBlankProject('T');
  return { ...p, scenes: [...p.scenes, { id: 'b', name: 'B', x: 400, y: 0, color: '#8DB596', commands: [] }] };
}

test('ligar cenas adiciona "Ir para" no fim da cena de origem', () => {
  const p0 = twoScenes();
  const a = p0.start;
  const p = addGotoLink(p0, a, 'b');
  expect(p.scenes[0]!.commands).toMatchObject([{ t: 'goto', scene: 'b' }]);
  expect(linkPairs(p)).toEqual([{ from: a, to: 'b', labels: ['ir para'] }]);
  expect(addGotoLink(p0, a, a)).toBe(p0); // não liga a cena a ela mesma
});

test('uma seta por par, com os rótulos juntos; remover desfaz todos', () => {
  let p = twoScenes();
  const a = p.start;
  p.scenes[0]!.commands = [
    { id: 'ch', t: 'choice', options: [{ text: { 'pt-BR': 'Sim' }, goto: 'b' }, { text: { 'pt-BR': 'Não' }, goto: 'b' }] },
    { id: 'i', t: 'if', cond: { any: [] }, then: 'b', else: null },
  ];
  p = addGotoLink(p, a, 'b');
  expect(linkPairs(p)).toEqual([{ from: a, to: 'b', labels: ['Sim', 'Não', 'se a condição valer', 'ir para'] }]);
  p = removeLink(p, a, 'b');
  expect(linkPairs(p)).toEqual([]);
  expect(p.scenes[0]!.commands.map((c) => c.t)).toEqual(['choice', 'if']); // escolha e condição ficam, sem destino
});

test('comentários: criar, editar e excluir', () => {
  const { project, id } = addNote(createBlankProject('T'), 10.4, 20.6);
  expect(project.notes[0]).toMatchObject({ x: 10, y: 21, text: '' });
  const p = updateNote(project, id, { text: 'afinidade sobe!', color: '#F4B8C0' });
  expect(p.notes[0]).toMatchObject({ text: 'afinidade sobe!', color: '#F4B8C0' });
  expect(deleteNote(p, id).notes).toEqual([]);
});

test('zonas: tamanho mínimo ao redimensionar', () => {
  const { project, id } = addZone(createBlankProject('T'), 0, 0);
  const p = updateZone(project, id, { w: 50, h: 500 });
  expect(p.zones[0]).toMatchObject({ w: ZONE_MIN_W, h: 500 });
  expect(deleteZone(p, id).zones).toEqual([]);
});
