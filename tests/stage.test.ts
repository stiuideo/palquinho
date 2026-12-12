import { expect, test } from 'vitest';
import { stageAt } from '../src/shared/stage';
import { createBlankProject } from '../src/shared/util';

function proj() {
  const p = createBlankProject('T');
  p.scenes[0]!.commands = [
    { id: '1', t: 'bg', asset: 'a1', transition: 'cut', duration: 0 },
    { id: '2', t: 'show', char: 'ana', expression: 'normal', x: 30, y: 0, scale: 1 },
    { id: '3', t: 'show', char: 'bruno', expression: 'normal', x: 70, y: 0, scale: 1 },
    { id: '4', t: 'say', who: 'ana', text: { 'pt-BR': 'Oi!' } },
    { id: '5', t: 'expr', char: 'ana', expression: 'sorrindo' },
    { id: '6', t: 'hide', char: 'bruno' },
    { id: '7', t: 'show', char: 'ana', expression: 'triste', x: 50, y: 5, scale: 1 },
    { id: '8', t: 'choice', options: [] },
  ];
  return p;
}

test('palco acompanha os comandos até o índice pedido', () => {
  const p = proj();
  const at = (n: number) => stageAt(p, p.start, n);
  expect(at(-1)).toEqual({ bg: null, chars: [], line: null });
  expect(at(0).bg).toBe('a1');
  expect(at(2).chars.map((c) => c.char)).toEqual(['ana', 'bruno']);
  expect(at(3).line).toEqual({ who: 'ana', text: 'Oi!' });
  expect(at(4).chars[0]).toMatchObject({ char: 'ana', expression: 'sorrindo', x: 30 });
  expect(at(5).chars.map((c) => c.char)).toEqual(['ana']);
  expect(at(6).chars).toEqual([{ char: 'ana', expression: 'triste', x: 50, y: 5, scale: 1 }]); // mostrar de novo reposiciona
  expect(at(7).line).toBeNull(); // escolha limpa a caixa de texto
  expect(at(99).chars).toHaveLength(1);
  expect(stageAt(p, 'nao-existe', 3)).toEqual({ bg: null, chars: [], line: null });
});
