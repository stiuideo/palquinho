import { describe, expect, test } from 'vitest';
import { addScene, deleteScene, freeSpot, freeSpotFor, NODE_H, NODE_W, sceneLinks, updateScene } from '../src/shared/scenes';
import type { Project, Scene } from '../src/shared/types';
import { createBlankProject } from '../src/shared/util';

const sc = (id: string, x: number, y: number, commands: Scene['commands'] = []): Scene =>
  ({ id, name: id, x, y, color: '#8DB596', commands });

function linked(): Project {
  const p = createBlankProject('T');
  return {
    ...p, start: 'a',
    scenes: [
      sc('a', 0, 0, [
        { id: 'g', t: 'goto', scene: 'b' },
        { id: 'ch', t: 'choice', options: [{ text: { 'pt-BR': 'Ajudar' }, goto: 'b' }, { text: {}, goto: 'c' }] },
      ]),
      sc('b', 300, 0, [{ id: 'i', t: 'if', cond: { any: [] }, then: 'c', else: 'a' }]),
      sc('c', 600, 0),
    ],
  };
}

describe('ligações', () => {
  test('vêm dos comandos ir para, escolha e condição', () => {
    expect(sceneLinks(linked()).map((l) => `${l.from}>${l.to}:${l.label}`)).toEqual([
      'a>b:ir para', 'a>b:Ajudar', 'a>c:opção 2', 'b>c:se a condição valer', 'b>a:senão',
    ]);
  });
  test('destino vazio ou inexistente não vira ligação', () => {
    const p = linked();
    p.scenes[2]!.commands.push({ id: 'x', t: 'goto', scene: '' }, { id: 'y', t: 'goto', scene: 'sumiu' });
    expect(sceneLinks(p)).toHaveLength(5);
  });
});

describe('criar, mudar e excluir cenas', () => {
  test('nova cena vai para um lugar livre, com nome e cor', () => {
    const p0 = createBlankProject('T');
    const s0 = p0.scenes[0]!;
    const { project, id } = addScene(p0, s0.x + NODE_W / 2, s0.y + NODE_H / 2);
    const s = project.scenes.find((x) => x.id === id)!;
    expect(s.name).toBe('Nova cena 1');
    expect(Math.abs(s.x - s0.x) >= NODE_W || Math.abs(s.y - s0.y) >= NODE_H).toBe(true);
    expect(addScene(project, 0, 0).project.scenes.at(-1)!.name).toBe('Nova cena 2');
  });
  test('lugar livre não encosta em nenhuma cena, mesmo com o mapa cheio', () => {
    const scenes = Array.from({ length: 50 }, (_, i) => sc('s' + i, (i % 10) * 220, Math.floor(i / 10) * 98));
    const spot = freeSpot(scenes, 500, 200);
    for (const s of scenes) expect(Math.abs(s.x - spot.x) >= NODE_W || Math.abs(s.y - spot.y) >= NODE_H).toBe(true);
  });
  test('renomear não muda o resto', () => {
    const p = updateScene(linked(), 'b', { name: 'Pátio' });
    expect(p.scenes.map((s) => s.name)).toEqual(['a', 'Pátio', 'c']);
  });
  test('excluir remove a cena e as ligações que chegavam nela', () => {
    const p = deleteScene(linked(), 'b');
    expect(p.scenes.map((s) => s.id)).toEqual(['a', 'c']);
    const a = p.scenes[0]!;
    expect(a.commands.map((c) => c.t)).toEqual(['choice']); // o "ir para b" saiu
    expect(sceneLinks(p).map((l) => `${l.from}>${l.to}`)).toEqual(['a>c']);
  });
  test('condição perde só o destino excluído', () => {
    const p = deleteScene(linked(), 'c');
    expect(p.scenes[1]!.commands[0]).toMatchObject({ then: '', else: 'a' });
  });
  test('a cena inicial não pode ser excluída', () => {
    expect(() => deleteScene(linked(), 'a')).toThrow(/inicial/);
  });
});

test('lugar livre genérico respeita o tamanho da caixa nova', () => {
  const taken: [number, number, number, number][] = [[0, 0, 300, 300]];
  const s = freeSpotFor(taken, 130, 46, 150, 150);
  const [tx, ty, tw, th] = taken[0]!;
  expect(s.x + 130 <= tx || tx + tw <= s.x || s.y + 46 <= ty || ty + th <= s.y).toBe(true);
});
