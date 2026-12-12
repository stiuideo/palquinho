import { useRef } from 'react';
import { IMAGE_TYPES, importImage, useMediaUrl } from '../media';
import { useEditor } from '../store';

/** Miniatura + lista das imagens do projeto + "Importar arquivo…". */
export function ImagePicker({ label, value, onChange, onImported, size = 72 }: {
  label: string;
  value: string | null;
  onChange: (assetId: string | null) => void;
  /** Chamado só quando um arquivo novo acabou de ser importado por aqui. */
  onImported?: (assetId: string) => void;
  size?: number;
}) {
  const assets = useEditor((s) => s.project!.assets).filter((a) => a.kind === 'image');
  const url = useMediaUrl(value);
  const input = useRef<HTMLInputElement>(null);

  return (
    <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
      <div aria-hidden style={{ width: size, height: size, flex: 'none', border: '2.5px solid var(--tinta)', borderRadius: 8,
        background: url ? `center / contain no-repeat url(${url}), var(--papel)` : 'var(--papel)' }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <select className="in" aria-label={label} value={value ?? ''}
          onChange={(e) => (e.target.value === '__import' ? input.current?.click() : onChange(e.target.value || null))}>
          <option value="">— nenhuma —</option>
          {assets.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          <option value="__import">Importar arquivo…</option>
        </select>
        <input ref={input} type="file" accept={IMAGE_TYPES} aria-label={`Arquivo para ${label}`} style={{ display: 'none' }}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            const id = await importImage(f);
            if (!id) return;
            onChange(id);
            onImported?.(id);
          }} />
      </div>
    </div>
  );
}
