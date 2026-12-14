import { expect, test } from 'vitest';
import { applyAssign, Engine, evalCond } from '../src/shared/engine';
import { parseScript } from '../src/shared/script/parse';
import type { Project } from '../src/shared/types';
import { createBlankProject } from '../src/shared/util';

/** Projeto pequeno escrito em roteiro: o mesmo texto que o autor digitaria. */
function story(): Project {
  const p = createBlankProject('T');
  p.scenes.push({ id: 's2', name: 'Final bom', x: 0, y: 0, color: '#fff', commands: [] });
  p.scenes.push({ id: 's3', name: 'Final ruim', x: 0, y: 0, color: '#fff', commands: [] });
  p.characters = [{ id: 'ana', name: 'Ana', color: '#f00', portrait: null, sprites: [{ expression: 'normal', asset: null }, { expression: 'sorrindo', asset: null }] }];
  p.assets = [{ id: 'i1', kind: 'image', name: 'Sala', file: 'a.png' }, { id: 'm1', kind: 'audio', name: 'Tema', file: 'tema.mp3' }];
  p.variables = [
    { id: 'af', name: 'afinidade', type: 'number', initial: 0 },
    { id: 'inv', name: 'inventario', type: 'list', initial: [] },
  ];
  const sc = (id: string, text: string) => {
    const s = p.scenes.find((x) => x.id === id)!;
    const r = parseScript(p, text);
    expect(r.errors).toEqual([]);
    s.commands = r.commands;
  };
  sc(p.start, [
    '[fundo Sala | dissolver 1]', '[música Tema]', '[mostrar Ana, normal | x 30]', 'Ana: Oi!', '[expressão Ana, sorrindo]',
    '? Ajudar -> Final bom | ~ afinidade += 2; inventario += chave', '? Ignorar -> Final ruim | se afinidade >= 1',
  ].join('\n'));
  sc('s3', ['Narração do fim.', '[fim]'].join('\n'));
  sc('s2', ['~ afinidade += 10', '[se afinidade > 5 -> Final ruim]', 'nunca aparece'].join('\n'));
  return p;
}

test('joga do começo ao fim, com visual, áudio, escolhas com condição e variáveis', () => {
  const p = story();
  const e = new Engine(p);
  let r = e.run();
  expect(r.block).toMatchObject({ type: 'say', who: 'ana' });
  expect(r.effects.map((x) => x.k)).toEqual(['bg', 'audio']);
  expect(e.state.view).toMatchObject({ bg: 'i1', music: 'm1', sprites: [{ char: 'ana', x: 30 }] });
  e.advance();
  r = e.run();
  expect(e.state.view.sprites[0]!.expression).toBe('sorrindo');
  // com afinidade 0, só a opção sem condição aparece
  expect(r.block).toEqual({ type: 'choice', options: [{ index: 0, text: { 'pt-BR': 'Ajudar' } }] });
  expect(e.choose(0)).toBeNull();
  expect(e.state.vars).toEqual({ af: 2, inv: ['chave'] });
  r = e.run(); // cena 2: soma 10, vai para a 3 por condição
  expect(e.state.vars.af).toBe(12);
  expect(r.block).toMatchObject({ type: 'say', who: null });
  e.advance();
  expect(e.run().block).toEqual({ type: 'end' });
});

test('condições e alterações', () => {
  const vars = { n: 3, b: false, l: ['a'] };
  expect(evalCond({ all: [{ var: 'n', op: '>=', value: 3 }, { not: { all: [{ var: 'b', op: '==', value: true }] } }] }, vars)).toBe(true);
  expect(evalCond({ any: [{ var: 'l', op: 'has', value: 'z' }, { var: 'l', op: '!has', value: 'z' }] }, vars)).toBe(true);
  expect(evalCond({ any: [] }, vars)).toBe(true);
  applyAssign(vars, { var: 'l', op: '+=', value: 'b' });
  applyAssign(vars, { var: 'l', op: '+=', value: 'b' }); // não repete item
  applyAssign(vars, { var: 'l', op: '-=', value: 'a' });
  applyAssign(vars, { var: 'b', op: 'toggle' });
  applyAssign(vars, { var: 'n', op: '-=', value: 1 });
  expect(vars).toEqual({ n: 2, b: true, l: ['b'] });
});

test('pendências viram avisos e o jogo segue; laço infinito vira erro, não trava', () => {
  const p = createBlankProject('T');
  p.scenes[0]!.commands = [
    { id: '1', t: 'goto', scene: '' },
    { id: '2', t: 'bg', asset: null, transition: 'cut', duration: 0 },
    { id: '3', t: 'say', who: '', text: { 'pt-BR': 'oi' } },
    { id: '4', t: 'choice', options: [{ text: { 'pt-BR': 'x' }, goto: '' }] },
    { id: '5', t: 'say', who: null, text: { 'pt-BR': 'depois' } },
  ];
  const e = new Engine(p);
  const r = e.run();
  expect(r.block).toMatchObject({ type: 'say', who: '' });
  expect(r.warnings.join('|')).toMatch(/ir para.*sem cena.*sem imagem.*sem personagem/);
  e.advance();
  expect(e.run().block.type).toBe('choice');
  expect(e.choose(0)).toMatch(/sem cena de destino/);
  expect(e.run().block).toMatchObject({ type: 'say', who: null });

  p.scenes[0]!.commands = [{ id: 'a', t: 'goto', scene: p.start }];
  expect(new Engine(p).run().block).toMatchObject({ type: 'error', message: expect.stringMatching(/laço infinito/) });
});

test('começar de outra cena e continuar de um estado guardado', () => {
  const p = story();
  const e = new Engine(p, Engine.initialState(p, 's3', { af: 7, inv: [] }));
  expect(e.run().block).toMatchObject({ type: 'say' });
  const copy = new Engine(p, e.state);
  copy.advance();
  expect(copy.run().block.type).toBe('end');
  expect(e.state.index).toBe(0); // o original não mudou
});
