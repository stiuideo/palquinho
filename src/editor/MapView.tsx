import React, { useRef, useState } from 'react';
import type { Project } from '../shared/types';
import { sceneLinks } from '../shared/engine';

const W = 190;
const H = 66;
const PALETTE = ['#E59AA4', '#7FA8C9', '#EBC25B', '#A99BC9'];

interface Props {
  p: Project;
  selected: string | null;
  onSelect: (id: string) => void;
  onAdd: (x: number, y: number) => void;
  edit: (fn: (d: Project) => void, key?: string) => void;
}

export function MapView({ p, selected, onSelect, onAdd, edit }: Props) {
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef<{ kind: 'node' | 'pan'; id?: string; sx: number; sy: number; ox: number; oy: number } | null>(null);

  const nodeDown = (e: React.PointerEvent, id: string, x: number, y: number) => {
    e.stopPropagation();
    onSelect(id);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { kind: 'node', id, sx: e.clientX, sy: e.clientY, ox: x, oy: y };
  };
  const bgDown = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { kind: 'pan', sx: e.clientX, sy: e.clientY, ox: pan.x, oy: pan.y };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const nx = d.ox + e.clientX - d.sx;
    const ny = d.oy + e.clientY - d.sy;
    if (d.kind === 'pan') setPan({ x: nx, y: ny });
    else
      edit((draft) => {
        const s = draft.scenes.find((q) => q.id === d.id);
        if (s) {
          s.x = Math.max(0, Math.round(nx));
          s.y = Math.max(0, Math.round(ny));
        }
      }, 'move:' + d.id);
  };
  const up = () => {
    drag.current = null;
  };

  const byId = new Map(p.scenes.map((s) => [s.id, s]));
  const edges: { key: string; d: string; dashed: boolean }[] = [];
  for (const s of p.scenes) {
    const seen = new Set<string>();
    for (const l of sceneLinks(s)) {
      const t = byId.get(l.to);
      const k = l.to + l.kind;
      if (!t || t.id === s.id || seen.has(k)) continue;
      seen.add(k);
      const x1 = s.x + W, y1 = s.y + H / 2, x2 = t.x, y2 = t.y + H / 2;
      const dx = Math.max(50, Math.abs(x2 - x1) / 2);
      edges.push({ key: s.id + k, d: `M${x1} ${y1} C${x1 + dx} ${y1} ${x2 - dx} ${y2} ${x2} ${y2}`, dashed: l.kind === 'else' });
    }
  }

  return (
    <section className="map" onPointerDown={bgDown} onPointerMove={move} onPointerUp={up} aria-label="Mapa de cenas">
      <div className="map-inner" style={{ transform: `translate(${pan.x}px, ${pan.y}px)` }}>
        <svg className="edges" width="4000" height="3000" aria-hidden="true">
          <defs>
            <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
              <path d="M0 0L10 5L0 10z" fill="#34303A" />
            </marker>
          </defs>
          {edges.map((e) => (
            <path key={e.key} d={e.d} fill="none" stroke="#34303A" strokeWidth="2.5" strokeDasharray={e.dashed ? '7 5' : undefined} markerEnd="url(#arrow)" />
          ))}
        </svg>
        {p.scenes.map((s, i) => {
          const isStart = s.id === p.start;
          const hasEnd = s.commands.some((c) => c.t === 'end');
          const color = isStart ? '#8DB596' : hasEnd ? '#A99BC9' : PALETTE[i % PALETTE.length];
          return (
            <div
              key={s.id}
              className={'node pc' + (selected === s.id ? ' sel' : '')}
              style={{ left: s.x, top: s.y, width: W, height: H, ['--bg' as string]: color }}
              onPointerDown={(e) => nodeDown(e, s.id, s.x, s.y)}
              data-scene={s.id}
            >
              <b>{s.name || 'Sem nome'}</b>
              <span>
                {s.commands.length} comando{s.commands.length === 1 ? '' : 's'}
                {isStart ? ' · início' : ''}
                {hasEnd ? ' · final' : ''}
              </span>
            </div>
          );
        })}
      </div>
      <button className="b add-scene" style={{ ['--bg' as string]: '#FAF4E6' }} onPointerDown={(e) => e.stopPropagation()} onClick={() => onAdd(60 - pan.x, 60 - pan.y)}>
        + Cena
      </button>
      <div className="map-hint">Arraste cenas para organizar · arraste o fundo para navegar</div>
    </section>
  );
}
