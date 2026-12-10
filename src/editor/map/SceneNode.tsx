import { memo, useRef } from 'react';
import { NODE_W } from '../../shared/scenes';
import type { Scene } from '../../shared/types';

interface Props {
  scene: Scene;
  x: number;
  y: number;
  zoom: number;
  isStart: boolean;
  selected: boolean;
  onSelect: (id: string) => void;
  onDrag: (id: string, x: number, y: number) => void;
  onDrop: (id: string, x: number, y: number) => void;
}

/** Um nó de cena no mapa: arrastar move, clicar seleciona. */
export const SceneNode = memo(function SceneNode({ scene, x, y, zoom, isStart, selected, onSelect, onDrag, onDrop }: Props) {
  const drag = useRef<{ px: number; py: number; moved: boolean; x: number; y: number } | null>(null);

  const n = scene.commands.length;
  const isEnd = scene.commands.some((c) => c.t === 'end');
  const sub = `${n} ${n === 1 ? 'comando' : 'comandos'}${isStart ? ' · início' : ''}${isEnd ? ' · final' : ''}`;

  type Drag = NonNullable<typeof drag.current>;
  const pos = (d: Drag, e: React.PointerEvent) => {
    return { x: Math.round(scene.x + (e.clientX - d.px) / zoom), y: Math.round(scene.y + (e.clientY - d.py) / zoom) };
  };

  return (
    <div
      className="pc scene-node"
      role="button"
      tabIndex={0}
      aria-label={`Cena ${scene.name}`}
      aria-pressed={selected}
      data-scene={scene.id}
      style={{ left: x, top: y, width: NODE_W, ['--bg' as string]: scene.color }}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelect(scene.id)}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        onSelect(scene.id);
        drag.current = { px: e.clientX, py: e.clientY, moved: false, x: scene.x, y: scene.y };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        // Só vira arraste depois de 3 px: um clique trêmulo não mexe a cena.
        if (!d.moved && Math.hypot(e.clientX - d.px, e.clientY - d.py) < 3) return;
        d.moved = true;
        const p = pos(d, e);
        onDrag(scene.id, p.x, p.y);
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        drag.current = null;
        if (d?.moved) {
          const p = pos(d, e);
          onDrop(scene.id, p.x, p.y);
        }
      }}
      onPointerCancel={() => {
        drag.current = null;
        onDrop(scene.id, scene.x, scene.y);
      }}
    >
      <b className="scene-name">{scene.name || 'sem nome'}</b>
      <br />
      <span className="scene-sub">{sub}</span>
    </div>
  );
});
