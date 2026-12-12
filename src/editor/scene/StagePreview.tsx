import { stageAt } from '../../shared/stage';
import type { Scene } from '../../shared/types';
import { useMediaUrl } from '../media';
import { editor, useEditor } from '../store';

function Sprite({ assetId, name, color, x, y, scale }: { assetId: string | null; name: string; color: string; x: number; y: number; scale: number }) {
  const url = useMediaUrl(assetId);
  return (
    <div className="stage-char" data-char={name} style={{ left: `${x}%`, bottom: `${y}%`, height: `${78 * scale}%` }}>
      {url ? <img src={url} alt={name} draggable={false} /> : <div className="stage-ghost" style={{ borderColor: color, color }}>{name}</div>}
    </div>
  );
}

/** Prévia do palco da cena, no ponto escolhido (um comando de cada vez). */
export function StagePreview({ scene }: { scene: Scene }) {
  const project = useEditor((s) => s.project)!;
  const at = useEditor((s) => s.previewAt);
  const total = scene.commands.length;
  const idx = at === null ? total - 1 : Math.min(at, total - 1);
  const st = stageAt(project, scene.id, idx);
  const bgUrl = useMediaUrl(st.bg);
  const who = st.line?.who;
  const speaker = who ? project.characters.find((c) => c.id === who) : null;
  const go = (d: -1 | 1) => {
    const n = Math.max(-1, Math.min(total - 1, idx + d));
    editor.setPreviewAt(n === total - 1 ? null : n);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div className="stage" data-testid="stage" style={bgUrl ? { background: `center / cover no-repeat url(${bgUrl})` } : undefined}>
        {st.chars.map((c) => {
          const ch = project.characters.find((x) => x.id === c.char);
          if (!ch) return null;
          return <Sprite key={c.char} assetId={ch.sprites.find((s) => s.expression === c.expression)?.asset ?? null}
            name={ch.name} color={ch.color} x={c.x} y={c.y} scale={c.scale} />;
        })}
        {st.line && (
          <div className="stage-box">
            {who === '' ? <b className="hint">(sem personagem)</b> : speaker ? <b style={{ color: speaker.color, filter: 'brightness(1.6)' }}>{speaker.name}</b> : null}
            <div>{st.line.text || '…'}</div>
          </div>
        )}
        {total === 0 && <div className="stage-empty">Palco vazio</div>}
      </div>
      <div className="row" style={{ gap: 8, justifyContent: 'center' }}>
        <button className="mini" aria-label="Comando anterior" disabled={idx < 0} onClick={() => go(-1)}>◀</button>
        <span className="hint" style={{ fontSize: 13 }} data-testid="stage-step">{total === 0 ? 'sem comandos' : `Palco após o comando ${idx + 1} de ${total}`}</span>
        <button className="mini" aria-label="Próximo comando" disabled={idx >= total - 1} onClick={() => go(1)}>▶</button>
      </div>
    </div>
  );
}
