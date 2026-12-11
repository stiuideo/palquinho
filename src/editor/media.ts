// Importar imagens para a pasta media/ do projeto e mostrá-las na tela.

import { useEffect, useState } from 'react';
import { addAsset, uniqueMediaName } from '../shared/characters';
import { editor, useEditor } from './store';
import { notify } from './ui/feedback';

export const IMAGE_TYPES = 'image/png,image/jpeg,image/webp';
const OK_TYPES = IMAGE_TYPES.split(',');

/** Copia a imagem para media/ e a registra no projeto. Devolve o id da mídia, ou null se falhar. */
export async function importImage(file: File): Promise<string | null> {
  const { project, folder } = editor.get();
  if (!project || !folder) return null;
  if (!OK_TYPES.includes(file.type)) {
    notify('Use uma imagem PNG, JPG ou WebP.', true);
    return null;
  }
  try {
    const fileName = uniqueMediaName(file.name, project.assets.map((a) => a.file));
    await folder.writeMedia(fileName, file);
    const label = file.name.replace(/\.[^.]+$/, '');
    let id = '';
    editor.edit((p) => {
      const r = addAsset(p, 'image', label, fileName);
      id = r.id;
      return r.project;
    });
    return id;
  } catch (e) {
    notify('Não consegui copiar a imagem: ' + (e instanceof Error ? e.message : String(e)), true);
    return null;
  }
}

const urls = new Map<string, string>();
let urlsFolder: unknown = null;

/** Endereço (blob:) para mostrar a mídia na tela, ou null enquanto carrega / se faltar o arquivo. */
export function useMediaUrl(assetId: string | null): string | null {
  const folder = useEditor((s) => s.folder);
  const file = useEditor((s) => s.project?.assets.find((a) => a.id === assetId)?.file ?? null);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (urlsFolder !== folder) {
      urls.forEach((u) => URL.revokeObjectURL(u));
      urls.clear();
      urlsFolder = folder;
    }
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
