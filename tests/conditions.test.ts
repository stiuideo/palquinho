import { expect, test } from 'vitest';
import {
  defaultAssign, defaultRule, describeAssign, describeCond, fromGroup, retargetRule, ruleCount, toGroup,
} from '../src/shared/conditions';
import type { Cond, Variable } from '../src/shared/types';
import { createBlankProject } from '../src/shared/util';

const vars: Variable[] = [
  { id: 'n', name: 'afinidade', type: 'number', initial: 0 },
  { id: 'b', name: 'ajudou_ana', type: 'boolean', initial: false },
  { id: 'l', name: 'inventario', type: 'list', initial: [] },
  { id: 't', name: 'nome', type: 'text', initial: '' },
];
const p = { ...createBlankProject('T'), variables: vars };

test('texto da condição em português, com grupos entre parênteses', () => {
  const c: Cond = {
    all: [
      { var: 'n', op: '>=', value: 2 },
      { any: [{ var: 'b', op: '==', value: false }, { var: 'l', op: 'has', value: 'chave' }] },
    ],
  };
  expect(describeCond(p, c)).toBe('afinidade >= 2 e (ajudou_ana == falso ou inventario tem chave)');
  expect(describeCond(p, { not: { var: 't', op: '==', value: 'Lia' } })).toBe('não (nome == “Lia”)');
  expect(describeCond(p, { all: [] })).toBe('(sem regras)');
  expect(describeCond(p, { var: 'zzz', op: '==', value: 1 })).toBe('(variável removida) == 1');
});

test('forma plana: ida e volta preserva a condição, inclusive "não"', () => {
  const c: Cond = { not: { any: [{ var: 'n', op: '<', value: 1 }, { all: [{ var: 'b', op: '==', value: true }] }] } };
  const g = toGroup(c);
  expect(g).toMatchObject({ mode: 'any', negate: true });
  expect(fromGroup(g)).toEqual(c);
  expect(fromGroup(toGroup({ var: 'n', op: '>', value: 3 }))).toEqual({ all: [{ var: 'n', op: '>', value: 3 }] });
  expect(ruleCount(c)).toBe(2);
});

test('regras e alterações padrão seguem o tipo da variável', () => {
  expect(defaultRule(vars[0])).toEqual({ var: 'n', op: '==', value: 0 });
  expect(defaultRule(vars[2])).toEqual({ var: 'l', op: 'has', value: '' });
  expect(defaultAssign(vars[1])).toEqual({ var: 'b', op: '=', value: true });
  expect(defaultAssign(vars[2])).toEqual({ var: 'l', op: '+=', value: '' });
  // trocar para variável do mesmo tipo mantém operação e valor; de outro tipo, recomeça
  const r = { var: 'n', op: '>=' as const, value: 5 };
  expect(retargetRule(r, vars[0], { ...vars[0]!, id: 'n2' })).toEqual({ var: 'n2', op: '>=', value: 5 });
  expect(retargetRule(r, vars[0], vars[2]!)).toEqual({ var: 'l', op: 'has', value: '' });
});

test('texto das alterações', () => {
  expect(describeAssign(p, { var: 'n', op: '+=', value: 1 })).toBe('afinidade += 1');
  expect(describeAssign(p, { var: 'b', op: 'toggle' })).toBe('ajudou_ana alterna');
  expect(describeAssign(p, { var: 'l', op: '+=', value: 'chave' })).toBe('inventario adiciona chave');
  expect(describeAssign(p, { var: 't', op: '=', value: 'Lia' })).toBe('nome = “Lia”');
});
