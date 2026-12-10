import { expect, test } from 'vitest';
import { fitView, MAX_ZOOM, MIN_ZOOM, toWorld, zoomAt } from '../src/editor/map/view';

test('zoom mantém parado o ponto debaixo do ponteiro', () => {
  const v = { x: 40, y: -20, z: 1 };
  const before = toWorld(v, 300, 200);
  const after = toWorld(zoomAt(v, 300, 200, 1.7), 300, 200);
  expect(after.x).toBeCloseTo(before.x);
  expect(after.y).toBeCloseTo(before.y);
});

test('zoom fica entre 30% e 250%', () => {
  expect(zoomAt({ x: 0, y: 0, z: 1 }, 0, 0, 99).z).toBe(MAX_ZOOM);
  expect(zoomAt({ x: 0, y: 0, z: 1 }, 0, 0, 0.01).z).toBe(MIN_ZOOM);
});

test('ajustar à tela enquadra tudo, sem passar de 100%', () => {
  const v = fitView([[0, 0, 2000, 500], [100, 800, 300, 900]], 1000, 600);
  const a = { x: v.x, y: v.y }, b = { x: v.x + 2000 * v.z, y: v.y + 900 * v.z };
  expect(a.x).toBeGreaterThanOrEqual(0);
  expect(a.y).toBeGreaterThanOrEqual(0);
  expect(b.x).toBeLessThanOrEqual(1000);
  expect(b.y).toBeLessThanOrEqual(600);
  expect(fitView([[0, 0, 100, 50]], 1000, 600).z).toBe(1);
});
