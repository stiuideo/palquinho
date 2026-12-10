import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Engine, evalCond, viewAt, sceneLinks } from '../src/shared/engine';
import type { Command, Project, Scene } from '../src/shared/types';
import { createBlankProject } from '../src/shared/util';

const L = (s: string) => ({ 'pt-BR': s });
let n = 0;
const id = () => 'c' + n++;
const say = (who: string | null, s: string): Command => ({ id: id(), t: 'say', who, text: L(s) });
const scene = (sid: string, commands: Command[]): Scene => ({ id: sid, name: sid, x: 0, y: 0, commands });

function project(scenes: Scene[], extra: Partial<Project> = {}): Project {
  return { ...createBlankProject('T'), scenes, start: scenes[0].id, ...extra };
}

test('fala, avanço e fim', () => {
  const e = new Engine(project([scene('a', [say(null, 'oi'), say(null, 'tchau')])]));
  let r = e.run();
  assert.equal(r.block.type, 'say');
  e.advance();
  r = e.run();
  assert.equal(r.block.type, 'say');
  e.advance();
  assert.equal(e.run().block.type, 'end');
});

test('comandos visuais viram view e efeitos', () => {
  const p = project([
    scene('a', [
      { id: id(), t: 'bg', asset: 'bg1', transition: 'dissolve', duration: 1 },
      { id: id(), t: 'show', char: 'ana', expression: 'feliz', x: 30, y: 5, scale: 1 },
      { id: id(), t: 'music', action: 'play', asset: 'm1', fade: 2 },
      { id: id(), t: 'fx', effect: 'fade-out', duration: 1 },
      say('ana', 'oi'),
    ]),
  ]);
  const e = new Engine(p);
  const r = e.run();
  assert.equal(e.state.view.bg, 'bg1');
  assert.deepEqual(e.state.view.sprites[0], { char: 'ana', expression: 'feliz', x: 30, y: 5, scale: 1 });
  assert.equal(e.state.view.music, 'm1');
  assert.equal(e.state.view.faded, true);
  assert.deepEqual(r.effects.map((x) => x.k), ['bg', 'audio', 'fx']);
});

test('variáveis, condição if e escolha filtrada por condição', () => {
  const p = project(
    [
      scene('a', [
        { id: id(), t: 'set', assign: { var: 'afinidade', op: '+=', value: 2 } },
        { id: id(), t: 'if', cond: { var: 'afinidade', op: '>=', value: 2 }, then: 'b', else: 'c' },
      ]),
      scene('b', [
        {
          id: id(), t: 'choice', options: [
            { text: L('sempre'), goto: 'c' },
            { text: L('só com chave'), goto: 'c', if: { var: 'itens', op: 'has', value: 'chave' } },
          ],
        },
      ]),
      scene('c', [say(null, 'fim de c')]),
    ],
    { variables: [{ name: 'afinidade', type: 'number', initial: 0 }, { name: 'itens', type: 'list', initial: [] }] },
  );
  const e = new Engine(p);
  let r = e.run();
  assert.equal(e.state.scene, 'b');
  assert.equal(r.block.type, 'choice');
  assert.equal((r.block as any).options.length, 1);
  // com a chave, a segunda opção aparece
  const e2 = new Engine(p, { ...e.state, vars: { ...e.state.vars, itens: ['chave'] } });
  assert.equal((e2.run().block as any).options.length, 2);
  e.choose(0);
  r = e.run();
  assert.equal(e.state.scene, 'c');
  assert.equal(r.block.type, 'say');
});

test('escolha altera variáveis e inventário', () => {
  const p = project(
    [
      scene('a', [
        { id: id(), t: 'choice', options: [{ text: L('pegar'), goto: 'b', set: [{ var: 'itens', op: 'push', value: 'chave' }, { var: 'ouro', op: '-=', value: 3 }] }] },
      ]),
      scene('b', [say(null, 'x')]),
    ],
    { variables: [{ name: 'itens', type: 'list', initial: [] }, { name: 'ouro', type: 'number', initial: 5 }] },
  );
  const e = new Engine(p);
  e.run();
  e.choose(0);
  assert.deepEqual(e.state.vars.itens, ['chave']);
  assert.equal(e.state.vars.ouro, 2);
});

test('condições complexas (final por combinação)', () => {
  const vars = { a: 3, flag: true, itens: ['chave', 'mapa'] };
  const c = { all: [{ var: 'a', op: '>' as const, value: 2 }, { any: [{ var: 'flag', op: '==' as const, value: false }, { var: 'itens', op: 'has' as const, value: 'mapa' }] }, { not: { var: 'itens', op: 'has' as const, value: 'espada' } }] };
  assert.equal(evalCond(c, vars), true);
  assert.equal(evalCond({ all: [c, { var: 'a', op: '<', value: 1 }] }, vars), false);
});

test('laço infinito sem fala é detectado', () => {
  const e = new Engine(project([scene('a', [{ id: id(), t: 'goto', scene: 'a' }])]));
  assert.throws(() => e.run(), /laço infinito/);
});

test('cortina bloqueia e continua após advance', () => {
  const e = new Engine(project([scene('a', [{ id: id(), t: 'curtain', kind: 'fade', duration: 1 }, say(null, 'depois')])]));
  assert.equal(e.run().block.type, 'curtain');
  e.advance();
  assert.equal(e.run().block.type, 'say');
});

test('estado é serializável e retoma na mesma fala (autosave)', () => {
  const p = project([scene('a', [say(null, '1'), say(null, '2')])]);
  const e = new Engine(p);
  e.run();
  e.advance();
  e.run();
  const saved = JSON.parse(JSON.stringify(e.state));
  const e2 = new Engine(p, saved);
  const r = e2.run();
  assert.equal((r.block as any).text['pt-BR'], '2');
});

test('viewAt e sceneLinks', () => {
  const s = scene('a', [
    { id: id(), t: 'bg', asset: 'x', transition: 'cut', duration: 0 },
    { id: id(), t: 'show', char: 'ana', expression: 'n', x: 10, y: 0, scale: 1 },
    { id: id(), t: 'choice', options: [{ text: L('1'), goto: 'b' }, { text: L('2'), goto: 'c' }] },
    { id: id(), t: 'if', cond: { all: [] }, then: 'd', else: 'e' },
  ]);
  const p = project([s]);
  assert.equal(viewAt(p, 'a', 0).sprites.length, 0);
  assert.equal(viewAt(p, 'a', 1).sprites.length, 1);
  assert.deepEqual(sceneLinks(s).map((l) => l.to), ['b', 'c', 'd', 'e']);
});
