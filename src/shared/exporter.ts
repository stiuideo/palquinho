// Monta o jogo exportado. É puro (não sabe de pastas nem do navegador): recebe o código da
// tela do jogo e uma função que lê a mídia. Assim dá para testar sem abrir nada.

import type { Project } from './types';
import { makeZip } from './zip';

export interface ExportInput {
  project: Project;
  playerJs: string;
  playerCss: string;
  /** Lê um arquivo de media/ do projeto. */
  readMedia(file: string): Promise<Uint8Array>;
}
export interface OutFile { path: string; data: string | Uint8Array }

const MIME: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif',
  mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav',
};
export const mimeOf = (file: string) => MIME[file.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream';

/** Mídias que o jogo pode precisar: as dos comandos e todas as imagens dos personagens. */
export function usedAssetIds(p: Project): Set<string> {
  const ids = new Set<string>();
  const add = (id: string | null | undefined) => { if (id) ids.add(id); };
  for (const s of p.scenes) {
    for (const c of s.commands) {
      if (c.t === 'bg' || c.t === 'sfx') add(c.asset);
      if ((c.t === 'music' || c.t === 'ambient') && c.action === 'play') add(c.asset);
    }
  }
  for (const ch of p.characters) {
    add(ch.portrait);
    for (const sp of ch.sprites) add(sp.asset);
  }
  return new Set([...ids].filter((id) => p.assets.some((a) => a.id === id)));
}

/** O projeto como o jogo precisa: sem comentários, zonas e mídias que não são usadas. */
export function gameProject(p: Project): Project {
  const used = usedAssetIds(p);
  return { ...p, notes: [], zones: [], assets: p.assets.filter((a) => used.has(a.id)) };
}

const escHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Texto seguro dentro de <script> e <style>: nada de "</script" no meio. */
const inScript = (s: string) => s.replace(/<\/(script|style)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
const jsonInScript = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

function page(input: ExportInput, project: Project, media: Record<string, string>): string {
  const p = input.project;
  return '<!doctype html>\n'
    + `<html lang="${escHtml(p.defaultLanguage)}"><head><meta charset="utf-8">`
    + '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
    + `<meta name="theme-color" content="#27434B"><meta name="generator" content="Palquinho"><title>${escHtml(p.name)}</title>`
    + '<style>html,body{margin:0;height:100%;background:#1F1C24;overscroll-behavior:none}#game{position:fixed;inset:0}</style>'
    + `<style>${inScript(input.playerCss)}</style></head>`
    + '<body><div id="game"></div>'
    + `<script>window.PALQUINHO_GAME=${jsonInScript({ project, media })};</script>`
    + `<script>${inScript(input.playerJs)}</script></body></html>\n`;
}

/** Formato pasta: index.html + media/ com os arquivos usados. */
export async function buildFolderExport(input: ExportInput): Promise<OutFile[]> {
  const project = gameProject(input.project);
  const files: OutFile[] = [];
  const media: Record<string, string> = {};
  for (const a of project.assets) {
    media[a.id] = 'media/' + encodeURIComponent(a.file);
    files.push({ path: 'media/' + a.file, data: await input.readMedia(a.file) });
  }
  files.unshift({ path: 'index.html', data: page(input, project, media) });
  return files;
}

function base64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Formato HTML único: a mídia vai dentro do próprio arquivo. */
export async function buildSingleHtml(input: ExportInput): Promise<string> {
  const project = gameProject(input.project);
  const media: Record<string, string> = {};
  for (const a of project.assets) media[a.id] = `data:${mimeOf(a.file)};base64,${base64(await input.readMedia(a.file))}`;
  return page(input, project, media);
}

/** Formato .zip: a mesma pasta, compactada (o itch.io pede assim). */
export async function buildZipExport(input: ExportInput): Promise<Uint8Array> {
  return makeZip(await buildFolderExport(input));
}
