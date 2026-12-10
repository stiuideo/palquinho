import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseScript } from '../src/shared/parse-script';
import { createBlankProject } from '../src/shared/util';

const p = createBlankProject('T');
p.characters = [{ id: 'ch_ana', name: 'Ana', color: '#e59aa4', sprites: [{ expression: 'sorrindo', asset: 'a1' }] }];
p.assets = [
  { id: 'a1', kind: 'image', name: 'Portão da escola', file: 'portao.png' },
  { id: 'a2', kind: 'audio', name: 'Tema suave', file: 'tema.mp3' },
];
p.scenes.push({ id: 's2', name: 'Ajudar', x: 0, y: 0, commands: [] });

test('falas, narração e expressão', () => {
  const r = parseScript('Ana: Oi!\nAna (sorrindo): Você chegou\nUma brisa passa.\nNarrador: Fim do dia', p);
  assert.deepEqual(r.commands.map((c) => c.t), ['say', 'expr', 'say', 'say', 'say']);
  assert.equal((r.commands[0] as any).who, 'ch_ana');
  assert.equal((r.commands[3] as any).who, null);
  assert.equal(r.warnings.length, 0);
});

test('comandos entre colchetes', () => {
  const r = parseScript('[fundo portao]\n[música tema]\n[parar música]\n[mostrar Ana, sorrindo]\n[tremer]\n[ir Ajudar]\n[fim]', p);
  assert.deepEqual(r.commands.map((c) => c.t), ['bg', 'music', 'music', 'show', 'fx', 'goto', 'end']);
  assert.equal((r.commands[0] as any).asset, 'a1');
  assert.equal((r.commands[2] as any).action, 'stop');
  assert.equal(r.warnings.length, 0);
});

test('escolhas seguidas formam um comando só', () => {
  const r = parseScript('? Ajudar com os cartazes -> Ajudar\n? Ir embora -> Ajudar\nAna: ok', p);
  assert.deepEqual(r.commands.map((c) => c.t), ['choice', 'say']);
  assert.equal((r.commands[0] as any).options.length, 2);
});

test('avisos para o que não existe', () => {
  const r = parseScript('Bruno: oi\n[fundo inexistente]\n[ir Nada]', p);
  assert.equal(r.warnings.length, 3);
});
