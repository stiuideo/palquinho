import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildFolderExport, buildSingleHtml, buildIdOf } from '../src/shared/exporter';
import { createBlankProject } from '../src/shared/util';

const p = createBlankProject('Jogo <teste> "x"');
p.assets = [{ id: 'a1', kind: 'image', name: 'fundo', file: 'fundo 1.png' }];
const input = {
  project: p,
  playerJs: 'window.Palquinho={boot(){}}; var s="</script>";',
  playerCss: '.pq-root{}',
  readAsset: async () => new Uint8Array([1, 2, 3]),
};

test('exporta pasta com index, player, jogo e mídia', async () => {
  const files = await buildFolderExport(input);
  const paths = files.map((f) => f.path).sort();
  assert.deepEqual(paths, ['game.js', 'index.html', 'media/fundo 1.png', 'player.js', 'style.css']);
  const game = files.find((f) => f.path === 'game.js')!.data as string;
  assert.match(game, /media\/fundo%201\.png/);
  assert.match(game, new RegExp(buildIdOf(p)));
  assert.match(files.find((f) => f.path === 'index.html')!.data as string, /&lt;teste&gt;/);
});

test('exporta HTML único com mídia embutida e sem fechar o script antes da hora', async () => {
  const html = await buildSingleHtml(input);
  assert.match(html, /data:image\/png;base64,AQID/);
  assert.equal((html.match(/<\/script>/g) ?? []).length, 3);
});

test('buildId muda quando o conteúdo muda', () => {
  const q = structuredClone(p);
  q.name = 'outro';
  assert.notEqual(buildIdOf(p), buildIdOf(q));
});
