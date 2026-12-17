import { expect, test } from 'vitest';
import { buildFolderExport, buildSingleHtml, gameProject, mimeOf, usedAssetIds } from '../src/shared/exporter';
import type { Project } from '../src/shared/types';
import { createBlankProject } from '../src/shared/util';

function project(): Project {
  const p = createBlankProject('Meu <jogo>');
  p.assets = [
    { id: 'bg', kind: 'image', name: 'Sala', file: 'sala de aula.png' },
    { id: 'm', kind: 'audio', name: 'Tema', file: 'tema.mp3' },
    { id: 'pt', kind: 'image', name: 'Ana', file: 'ana.webp' },
    { id: 'nada', kind: 'image', name: 'Sobra', file: 'sobra.png' },
  ];
  p.characters = [{ id: 'ana', name: 'Ana', color: '#f00', portrait: 'pt', sprites: [] }];
  p.notes = [{ id: 'n', x: 0, y: 0, text: 'nota', color: '#fff' } as Project['notes'][number]];
  p.scenes[0]!.commands = [
    { id: '1', t: 'bg', asset: 'bg', transition: 'cut', duration: 0 },
    { id: '2', t: 'music', action: 'play', asset: 'm', fade: 0 },
    { id: '3', t: 'say', who: null, text: { 'pt-BR': 'Cuidado: </script><b>oi' } },
  ];
  return p;
}
const input = (p: Project) => ({
  project: p, playerJs: 'console.log("</script>")', playerCss: '.pq{}',
  readMedia: async (file: string) => new TextEncoder().encode('dados de ' + file),
});

test('só leva a mídia usada e tira o que é só do editor', () => {
  const p = project();
  expect([...usedAssetIds(p)].sort()).toEqual(['bg', 'm', 'pt']);
  const g = gameProject(p);
  expect(g.notes).toEqual([]);
  expect(g.assets.map((a) => a.id)).not.toContain('nada');
  expect(mimeOf('x.JPG')).toBe('image/jpeg');
});

test('pasta: index.html e a mídia em media/', async () => {
  const files = await buildFolderExport(input(project()));
  expect(files.map((f) => f.path)).toEqual(['index.html', 'media/sala de aula.png', 'media/tema.mp3', 'media/ana.webp']);
  const html = files[0]!.data as string;
  expect(html).toContain('<title>Meu &lt;jogo&gt;</title>');
  expect(html).toContain('"bg":"media/sala%20de%20aula.png"');
  // nada dentro do jogo fecha o <script> antes da hora
  expect(html.match(/<\/script>/g)).toHaveLength(2);
});

test('HTML único: mídia embutida e o jogo roda os dados certos', async () => {
  const html = await buildSingleHtml(input(project()));
  expect(html).toContain(`data:audio/mpeg;base64,${btoa('dados de tema.mp3')}`);
  const json = html.match(/window\.PALQUINHO_GAME=(.*?);<\/script>/)![1]!;
  const data = JSON.parse(json);
  expect(data.project.scenes[0].commands[2].text['pt-BR']).toBe('Cuidado: </script><b>oi');
  expect(Object.keys(data.media).sort()).toEqual(['bg', 'm', 'pt']);
});
