import type { LinkPair } from '../../shared/scenes';
import { curveMid, curvePath, edgeCurve, type Pt } from './geometry';

interface Props {
  pairs: LinkPair[];
  posOf: (sceneId: string) => Pt | undefined;
  nameOf: (sceneId: string) => string;
  selected: string | null;
  onSelect: (key: string) => void;
  onRemove: (pair: LinkPair) => void;
}

const keyOf = (p: LinkPair) => `${p.from}>${p.to}`;
const shorten = (s: string) => (s.length > 20 ? s.slice(0, 19) + '…' : s);

/** Setas entre cenas e os rótulos delas. Clicar no rótulo seleciona e mostra "Remover ligação". */
export function Edges({ pairs, posOf, nameOf, selected, onSelect, onRemove }: Props) {
  const drawn = pairs.flatMap((p) => {
    const a = posOf(p.from), b = posOf(p.to);
    return a && b ? [{ p, c: edgeCurve(a, b, p.from === p.to) }] : [];
  });
  return (
    <>
      <svg className="edges" aria-hidden="true">
        <defs>
          <marker id="ah" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto">
            <path d="M0 0L8 4.5L0 9Z" fill="var(--tinta)" />
          </marker>
        </defs>
        {drawn.map(({ p, c }) => <path key={keyOf(p)} d={curvePath(c)} markerEnd="url(#ah)" />)}
      </svg>
      {drawn.map(({ p, c }) => {
        const m = curveMid(c), key = keyOf(p), on = key === selected;
        const label = p.labels.join(' / ');
        return (
          <div key={key} className={`edge-chip ${on ? 'is-selected' : ''}`} style={{ left: m.x, top: m.y }}
            role="button" tabIndex={0} aria-label={`Ligação ${nameOf(p.from)} → ${nameOf(p.to)}: ${label}`} title={label}
            onPointerDown={(e) => {
              if (e.button !== 0 || e.target instanceof HTMLButtonElement) return;
              e.stopPropagation();
              onSelect(key);
            }}
            onKeyDown={(e) => e.key === 'Enter' && onSelect(key)}>
            <span>{shorten(label)}</span>
            {on && <button className="mini" onClick={() => onRemove(p)}>Remover ligação</button>}
          </div>
        );
      })}
    </>
  );
}
