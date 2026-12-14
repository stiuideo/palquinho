// Importar imagens para a pasta media/ do projeto e mostrá-las na tela.

import { useEffect, useState } from 'react';
import { addAsset, uniqueMediaName } from '../shared/characters';
import type { AssetKind } from '../shared/types';
import { editor, useEditor } from './store';
import { notify } from './ui/feedback';

export const IMAGE_TYPES = 'image/png,image/jpeg,image/webp';
export const AUDIO_TYPES = 'audio/mpeg,audio/ogg,audio/wav,audio/x-wav,audio/wave';
const TYPES: Record<AssetKind, string[]> = { image: IMAGE_TYPES.split(','), audio: AUDIO_TYPES.split(',') };
const BAD_TYPE: Record<AssetKind, string> = { image: 'Use uma imagem PNG, JPG ou WebP.', audio: 'Use um áudio MP3, OGG ou WAV.' };

/** Copia o arquivo para media/ e o registra no projeto. Devolve o id da mídia, ou null se falhar. */
export async function importMedia(file: File, kind: AssetKind): Promise<string | null> {
  const { project, folder } = editor.get();
  if (!project || !folder) return null;
  if (!TYPES[kind].includes(file.type)) {
    notify(BAD_TYPE[kind], true);
    return null;
  }
  try {
    const fileName = uniqueMediaName(file.name, project.assets.map((a) => a.file));
    await folder.writeMedia(fileName, file);
    const label = file.name.replace(/\.[^.]+$/, '');
    let id = '';
    editor.edit((p) => {
      const r = addAsset(p, kind, label, fileName);
      id = r.id;
      return r.project;
    });
    return id;
  } catch (e) {
    notify('Não consegui copiar a imagem: ' + (e instanceof Error ? e.message : String(e)), true);
    return null;
  }
}

export const importImage = (file: File) => importMedia(file, 'image');

const urls = new Map<string, string>();
let urlsFolder: unknown = null;

function syncCache(folder: unknown) {
  if (urlsFolder !== folder) {
    urls.forEach((u) => URL.revokeObjectURL(u));
    urls.clear();
    urlsFolder = folder;
  }
}

/** Endereço (blob:) de uma mídia do projeto aberto, ou null se faltar o arquivo. */
export async function loadMediaUrl(assetId: string | null): Promise<string | null> {
  const { project, folder } = editor.get();
  const file = project?.assets.find((a) => a.id === assetId)?.file;
  if (!file || !folder) return null;
  syncCache(folder);
  const cached = urls.get(file);
  if (cached) return cached;
  try {
    const u = URL.createObjectURL(await folder.readMedia(file));
    urls.set(file, u);
    return u;
  } catch {
    return null;
  }
}

/** Endereço (blob:) para mostrar a mídia na tela, ou null enquanto carrega / se faltar o arquivo. */
export function useMediaUrl(assetId: string | null): string | null {
  const folder = useEditor((s) => s.folder);
  const file = useEditor((s) => s.project?.assets.find((a) => a.id === assetId)?.file ?? null);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    syncCache(folder);
    if (!file || !folder) return setUrl(null);
    const cached = urls.get(file);
    if (cached) return setUrl(cached);
    let alive = true;
    folder.readMedia(file).then(
      (blob) => {
        const u = URL.createObjectURL(blob);
        urls.set(file, u);
        if (alive) setUrl(u);
      },
      () => alive && setUrl(null),
    );
    return () => { alive = false; };
  }, [file, folder]);
  return url;
}
