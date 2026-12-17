/// <reference types="node" />
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { crc32, makeZip } from '../src/shared/zip';

test('crc32 confere com o valor conhecido', () => {
  expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
});

test('o .zip abre num descompactador comum, com acentos e pastas', async () => {
  const html = '<p>olá</p>'.repeat(200);
  const png = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);
  const zip = await makeZip([{ path: 'index.html', data: html }, { path: 'media/fundo café.png', data: png }]);
  const dir = mkdtempSync(join(tmpdir(), 'zip-'));
  writeFileSync(join(dir, 'jogo.zip'), zip);
  // Python vem em qualquer máquina de CI e lê .zip pelo módulo padrão.
  execFileSync('python3', ['-I', '-c', 'import zipfile,sys; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])', join(dir, 'jogo.zip'), dir]);
  expect(readFileSync(join(dir, 'index.html'), 'utf8')).toBe(html);
  expect([...readFileSync(join(dir, 'media', 'fundo café.png'))]).toEqual([...png]);
  expect(zip.length).toBeLessThan(html.length); // o html foi comprimido
});
