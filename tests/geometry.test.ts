import { expect, test } from 'vitest';
import { curveMid, edgeCurve, noteSize } from '../src/editor/map/geometry';
import { NODE_H, NODE_W } from '../src/shared/scenes';

test('destino à direita: sai da direita, entra pela esquerda', () => {
  const c = edgeCurve({ x: 0, y: 0 }, { x: 400, y: 100 });
  expect([c[0], c[1]]).toEqual([NODE_W, NODE_H / 2]);
  expect([c[6], c[7]]).toEqual([400, 100 + NODE_H / 2]);
});

test('destino à esquerda ou embaixo: sai por baixo, entra pela direita', () => {
  const c = edgeCurve({ x: 300, y: 0 }, { x: 0, y: 200 });
  expect([c[0], c[1]]).toEqual([300 + NODE_W / 2, NODE_H]);
  expect([c[6], c[7]]).toEqual([NODE_W, 200 + NODE_H / 2]);
});

test('rótulo fica no meio da curva', () => {
  expect(curveMid([0, 0, 0, 0, 100, 0, 100, 0])).toEqual({ x: 50, y: 0 });
});

test('post-it cresce com o texto, até 240 px, e quebra linhas', () => {
  expect(noteSize('').w).toBe(130);
  expect(noteSize('ajudou a Ana? afinidade sobe!').w).toBe(240);
  expect(noteSize('a\nb\nc').rows).toBe(3);
  expect(noteSize('x'.repeat(60)).rows).toBe(3);
});
