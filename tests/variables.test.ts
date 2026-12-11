import { expect, test } from 'vitest';
import type { Project } from '../src/shared/types';
import { createBlankProject } from '../src/shared/util';
import {
  addVariable, deleteVariable, updateVariable, variableNameProblem, variableUsage,
} from '../src/shared/variables';

function withVar(): { p: Project; id: string } {
  const r = addVariable(createBlankProject('T'));
  return { p: updateVariable(r.project, r.id, { name: 'afinidade' }), id: r.id };
}

test('variável nova: nome único e valor inicial 0', () => {
  const a = addVariable(createBlankProject('T'));
  const b = addVariable(a.project);
  expect(b.project.variables.map((v) => v.name)).toEqual(['variavel_1', 'variavel_2']);
  expect(b.project.variables[0]!.initial).toBe(0);
});

test('nomes: sem espaço, sem repetir (ignora maiúsculas), sem palavras reservadas', () => {
  const { p, id } = withVar();
  expect(variableNameProblem(p, 'ajudou_ana')).toBeNull();
  expect(variableNameProblem(p, 'ação_1')).toBeNull();
  expect(variableNameProblem(p, '')).toMatch(/nome/);
  expect(variableNameProblem(p, 'minha var')).toMatch(/espaços/);
  expect(variableNameProblem(p, '1var')).toMatch(/número/);
  expect(variableNameProblem(p, 'Afinidade')).toMatch(/Já existe/);
  expect(variableNameProblem(p, 'Afinidade', id)).toBeNull(); // o próprio nome pode mudar de maiúscula
  expect(variableNameProblem(p, 'tem')).toMatch(/reservada/);
  expect(updateVariable(p, id, { name: 'com espaço' })).toBe(p);
});

function used(): { p: Project; id: string } {
  const { p, id } = withVar();
  const other = addVariable(p);
  p.scenes[0]!.commands = [
    { id: 'c1', t: 'set', assign: { var: id, op: '+=', value: 1 } },
    { id: 'c2', t: 'say', who: null, text: { 'pt-BR': 'oi' } },
    { id: 'c3', t: 'if', cond: { var: id, op: '>=', value: 2 }, then: p.start, else: null },
    { id: 'c4', t: 'if', cond: { all: [{ var: id, op: '>', value: 0 }, { var: other.id, op: '==', value: 1 }] }, then: p.start, else: null },
    {
      id: 'c5', t: 'choice',
      options: [{ text: { 'pt-BR': 'A' }, goto: p.start, if: { var: id, op: '>', value: 0 }, set: [{ var: id, op: '+=', value: 1 }] }],
    },
  ];
  return { p: { ...other.project, scenes: p.scenes }, id };
}

test('"usada em" lista as cenas que usam a variável', () => {
  const { p, id } = used();
  expect(variableUsage(p, id)).toEqual([p.start]);
  expect(variableUsage(p, 'nada')).toEqual([]);
});

test('tipo só muda enquanto a variável não é usada; ao mudar, o valor inicial reinicia', () => {
  const { p, id } = used();
  expect(updateVariable(p, id, { type: 'text' })).toBe(p);
  const free = addVariable(createBlankProject('T'));
  const q = updateVariable(free.project, free.id, { initial: 5 });
  const r = updateVariable(q, free.id, { type: 'list' });
  expect(r.variables[0]).toMatchObject({ type: 'list', initial: [] });
});

test('excluir limpa o que usava a variável', () => {
  const { p, id } = used();
  const q = deleteVariable(p, id);
  expect(q.variables).toHaveLength(1);
  const cmds = q.scenes[0]!.commands;
  expect(cmds.map((c) => c.id)).toEqual(['c2', 'c4', 'c5']); // "definir" e o "se" só dela saíram
  expect(cmds[1]).toMatchObject({ cond: { all: [{ var: p.variables[1]!.id }] } });
  expect(cmds[2]).toMatchObject({ options: [{ goto: p.start }] });
  expect(JSON.stringify(cmds[2])).not.toContain('"if"');
  expect(JSON.stringify(cmds[2])).not.toContain('"set"');
  expect(variableUsage(q, id)).toEqual([]);
});
