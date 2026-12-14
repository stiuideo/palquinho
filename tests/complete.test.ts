import { expect, test } from 'vitest';
import { completeAt } from '../src/shared/script/complete';
import type { Project } from '../src/shared/types';
import { createBlankProject } from '../src/shared/util';

function proj(): Project {
  const p = createBlankProject('T');
  p.scenes.push({ id: 's2', name: 'Ajudar Ana', x: 0, y: 0, color: '#fff', commands: [] });
  p.characters = [
    { id: 'ana', name: 'Ana', color: '#f00', portrait: null, sprites: [{ expression: 'normal', asset: null }, { expression: 'sorrindo', asset: null }] },
    { id: 'bru', name: 'Bruno Lima', color: '#00f', portrait: null, sprites: [{ expression: 'normal', asset: null }] },
  ];
  p.assets = [
    { id: 'i1', kind: 'image', name: 'Sala de aula', file: 'a.png' },
    { id: 'm1', kind: 'audio', name: 'Tema', file: 'tema.mp3' },
  ];
  p.variables = [
    { id: 'af', name: 'afinidade', type: 'number', initial: 0 },
    { id: 'aj', name: 'ajudou_ana', type: 'boolean', initial: false },
    { id: 'inv', name: 'inventario', type: 'list', initial: ['chave', 'mapa'] },
  ];
  return p;
}
const p = proj();
/** Completa no fim do texto; devolve o que sobra depois de aplicar a primeira sugestão. */
const at = (t: string) => completeAt(p, t, t.length);
const first = (t: string) => {
  const c = at(t);
  return c ? t.slice(0, c.from) + c.items[0]!.insert + t.slice(c.to) : null;
};
const labels = (t: string) => at(t)?.items.map((i) => i.label);

test('começo de linha: personagens viram "Nome: "', () => {
  expect(first('br')).toBe('Bruno Lima: ');
  expect(first('An')).toBe('Ana: ');
  expect(labels('')).toEqual(['Ana', 'Bruno Lima']);
  expect(at('')!.expecting).toBe(false); // linha vazia: só aparece quando o usuário aperta Tab
  expect(at('Ana: oi')).toBeNull(); // depois dos ":" é texto livre
});

test('comandos entre colchetes', () => {
  expect(first('[fu')).toBe('[fundo ');
  expect(first('[fi')).toBe('[fim]');
  expect(labels('[m')!.slice(0, 2)).toEqual(['[mostrar', '[música']);
  expect(first('[exp')).toBe('[expressão ');
});

test('mídias, personagens, expressões e cenas dentro dos comandos', () => {
  expect(first('[fundo sa')).toBe('[fundo Sala de aula');
  expect(first('[mostrar bru')).toBe('[mostrar Bruno Lima');
  expect(labels('[mostrar Ana, ')).toEqual(['normal', 'sorrindo']);
  expect(first('[expressão Ana, so')).toBe('[expressão Ana, sorrindo');
  expect(first('[música te')).toBe('[música Tema');
  expect(first('[efeito ')).toBe('[efeito Tema');
  expect(first('[ir aj')).toBe('[ir Ajudar Ana');
  expect(first('? Ajudar -> in')).toBe('? Ajudar -> Início');
  expect(first('[fundo Sala de aula | di')).toBe('[fundo Sala de aula | dissolver');
  expect(first('[parar mu')).toBe('[parar música');
  expect(first('[cortina es')).toBe('[cortina escurecer');
  expect(labels('Ana (')).toEqual(['normal', 'sorrindo']);
  expect(first('Ana (so')).toBe('Ana (sorrindo');
});

test('variáveis, operações e valores', () => {
  expect(first('~ afi')).toBe('~ afinidade');
  expect(labels('~ afinidade ')).toEqual(['=', '+=', '-=']);
  expect(first('~ ajudou_ana al')).toBe('~ ajudou_ana alterna');
  expect(labels('~ inventario += ')).toEqual(['chave', 'mapa']);
  expect(first('~ ajudou_ana = ')).toBe('~ ajudou_ana = verdadeiro');
  expect(first('[se afi')).toBe('[se afinidade');
  expect(labels('[se afinidade ')).toEqual(['==', '!=', '>', '>=', '<', '<=']);
  expect(first('[se inventario t')).toBe('[se inventario tem');
  expect(first('[se inventario tem ma')).toBe('[se inventario tem mapa');
  expect(first('[se afinidade >= 2 e aju')).toBe('[se afinidade >= 2 e ajudou_ana');
  expect(first('[se afinidade >= 2 ou (aju')).toBe('[se afinidade >= 2 ou (ajudou_ana');
  expect(first('? Ajudar -> Início | se inv')).toBe('? Ajudar -> Início | se inventario');
  expect(first('? Ajudar -> Início | ~ af')).toBe('? Ajudar -> Início | ~ afinidade');
  expect(labels('? Ajudar -> Início | ~ afinidade += 1; ')).toHaveLength(3);
  expect(first('? A -> ? | ~ ajudou_ana = v')).toBe('? A -> ? | ~ ajudou_ana = verdadeiro');
});

test('só olha a linha do cursor e a faixa substituída é a do trecho digitado', () => {
  const t = 'Ana: oi\n[fu';
  const c = completeAt(p, t, t.length)!;
  expect([c.from, c.to]).toEqual([t.length - 2, t.length]);
  expect(completeAt(p, 'Ana: oi\n[fu\nresto', 11)!.items[0]!.insert).toBe('fundo ');
});

test('nomes ambíguos usam #id e nomes com símbolos vão entre aspas', () => {
  const q = proj();
  q.assets.push({ id: 'i2', kind: 'image', name: 'Sala de aula', file: 'b.png' });
  q.scenes.push({ id: 's3', name: 'Palco | vazio', x: 0, y: 0, color: '#fff', commands: [] });
  expect(completeAt(q, '[fundo sa', 9)!.items.map((i) => i.insert)).toEqual(['#i1', '#i2']);
  expect(completeAt(q, '[ir pal', 7)!.items[0]!.insert).toBe('"Palco | vazio"');
});
