import { useRef } from 'react';
import type { AssetKind } from '../../shared/types';
import { AUDIO_TYPES, IMAGE_TYPES, importMedia, useMediaUrl } from '../media';
import { useEditor } from '../store';

let playing: HTMLAudioElement | null = null;

/** Lista de mídias de um tipo + "Importar arquivo…", com miniatura (imagem) ou botão de ouvir (áudio). */
export function AssetSelect({ kind, label, value, onChange }: {
  kind: AssetKind;
  label: string;
  value: string | null;
  onChange: (assetId: string | null) => void;
}) {
  const assets = useEditor((s) => s.project!.assets).filter((a) => a.kind === kind);
  const url = useMediaUrl(value);
  const input = useRef<HTMLInputElement>(null);

  const listen = () => {
    playing?.pause();
    if (!url) return;
    playing = new Audio(url);
    void playing.play().catch(() => undefined);
  };

  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
      {kind === 'image' && (
        <div aria-hidden style={{ width: 44, height: 44, flex: 'none', border: '2px solid var(--tinta)', borderRadius: 5,
          background: url ? `center / contain no-repeat url(${url}), var(--papel)` : 'var(--papel)' }} />
      )}
      <select className="in" aria-label={label} value={value ?? ''} style={{ flex: 1, minWidth: 0 }}
        onChange={(e) => (e.target.value === '__import' ? input.current?.click() : onChange(e.target.value || null))}>
        <option value="">— escolha —</option>
        {assets.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        <option value="__import">Importar arquivo…</option>
      </select>
      {kind === 'audio' && <button className="mini" aria-label={`Ouvir ${label}`} disabled={!url} onClick={listen}>▶ ouvir</button>}
      <input ref={input} type="file" accept={kind === 'image' ? IMAGE_TYPES : AUDIO_TYPES} aria-label={`Arquivo para ${label}`} style={{ display: 'none' }}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          const id = await importMedia(f, kind);
          if (id) onChange(id);
        }} />
    </div>
  );
}
