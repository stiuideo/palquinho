// Gera o jogo exportado. Não depende de Electron: recebe o código do player e uma
// função para ler as mídias, então dá para testar em Node.

import type { GameData, Project } from './types';
import { hashString, mimeOf } from './util';

export interface ExportInput {
  project: Project;
  playerJs: string;
  playerCss: string;
  /** Lê um arquivo de mídia do projeto (caminho relativo a media/). */
  readAsset(file: string): Promise<Uint8Array>;
}
export interface OutFile {
  path: string;
  data: string | Uint8Array;
}

/** Muda sempre que o conteúdo do jogo muda: é o que invalida o autosave antigo. */
export const buildIdOf = (project: Project) => hashString(JSON.stringify(project));

const escHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const jsonForScript = (v: unknown) =>
  JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const jsForScript = (js: string) => js.replace(/<\/script/gi, '<\\/script');

const HEAD = (title: string) =>
  `<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${escHtml(title)}</title>` +
  `<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;700&family=Fraunces:wght@500;700;800&display=swap" rel="stylesheet">`;
const BOOT = `Palquinho.boot(document.getElementById('game'), window.PALQUINHO_GAME);`;

function gameData(project: Project, assetUrls: Record<string, string>): GameData {
  return { ...project, buildId: buildIdOf(project), assetUrls };
}

const usedAssets = (project: Project) => project.assets.filter((a) => a.kind === 'image' || a.kind === 'audio');

/** Formato 1: pasta com index.html + arquivos de mídia. */
export async function buildFolderExport(input: ExportInput): Promise<OutFile[]> {
  const { project } = input;
  const urls: Record<string, string> = {};
  const files: OutFile[] = [];
  for (const a of usedAssets(project)) {
    urls[a.id] = 'media/' + a.file.split('/').map(encodeURIComponent).join('/');
    files.push({ path: 'media/' + a.file, data: await input.readAsset(a.file) });
  }
  const html =
    `<!doctype html><html lang="${escHtml(project.defaultLanguage)}"><head>${HEAD(project.name)}` +
    `<link rel="stylesheet" href="style.css"></head><body><div id="game"></div>` +
    `<script src="game.js"></script><script src="player.js"></script><script>${BOOT}</script></body></html>`;
  files.push(
    { path: 'index.html', data: html },
    { path: 'style.css', data: input.playerCss },
    { path: 'player.js', data: input.playerJs },
    { path: 'game.js', data: `window.PALQUINHO_GAME=${jsonForScript(gameData(project, urls))};` },
  );
  return files;
}

/** Formato 2: um único .html com tudo embutido. */
export async function buildSingleHtml(input: ExportInput): Promise<string> {
  const { project } = input;
  const urls: Record<string, string> = {};
  for (const a of usedAssets(project)) {
    const bytes = await input.readAsset(a.file);
    urls[a.id] = `data:${mimeOf(a.file)};base64,${Buffer.from(bytes).toString('base64')}`;
  }
  return (
    `<!doctype html><html lang="${escHtml(project.defaultLanguage)}"><head>${HEAD(project.name)}` +
    `<style>${input.playerCss}</style></head><body><div id="game"></div>` +
    `<script>window.PALQUINHO_GAME=${jsonForScript(gameData(project, urls))};</script>` +
    `<script>${jsForScript(input.playerJs)}</script><script>${BOOT}</script></body></html>`
  );
}
