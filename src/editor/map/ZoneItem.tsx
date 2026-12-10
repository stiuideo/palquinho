import { memo } from 'react';
import { ZONE_COLORS } from '../../shared/board';
import type { Zone } from '../../shared/types';
import { Swatches } from './Swatches';
import { useDrag } from './useDrag';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Props {
  zone: Zone;
  box: Box;
  zoom: number;
  selected: boolean;
  onSelect: (id: string) => void;
  onDrag: (id: string, b: Box) => void;
  onDrop: (id: string, b: Box) => void;
  onChange: (id: string, patch: Partial<Zone>) => void;
  onDelete: (id: string) => void;
}

/** Zona: moldura com nome, sempre atrás das cenas. Arraste para mover; o canto redimensiona. */
export const ZoneItem = memo(function ZoneItem(props: Props) {
  const { zone, box, zoom, selected, onSelect, onDrag, onDrop, onChange, onDelete } = props;
  const z = zone;
  const move = useDrag({
    zoom,
    onPress: () => onSelect(z.id),
    onMove: (dx, dy) => onDrag(z.id, { x: z.x + dx, y: z.y + dy, w: z.w, h: z.h }),
    onEnd: (dx, dy, moved) => onDrop(z.id, moved ? { x: z.x + dx, y: z.y + dy, w: z.w, h: z.h } : z),
  });
  const resize = useDrag({
    zoom,
    onMove: (dx, dy) => onDrag(z.id, { x: z.x, y: z.y, w: Math.max(200, z.w + dx), h: Math.max(120, z.h + dy) }),
    onEnd: (dx, dy, moved) => onDrop(z.id, moved ? { x: z.x, y: z.y, w: z.w + dx, h: z.h + dy } : z),
  });

  return (
    <div className={`zone ${selected ? 'is-selected' : ''}`} data-zone={z.id}
      style={{ left: box.x, top: box.y, width: box.w, height: box.h, background: `${z.color}4D` }}
      onPointerDown={(e) => {
        if (e.target instanceof HTMLInputElement) {
          onSelect(z.id);
          e.stopPropagation();
        } else move(e);
      }}>
      <input aria-label="Nome da zona" placeholder="Nome da zona" value={z.title}
        onChange={(e) => onChange(z.id, { title: e.target.value })} />
      {selected && (
        <>
          <Swatches colors={ZONE_COLORS} current={z.color} onPick={(c) => onChange(z.id, { color: c })}
            onDelete={() => onDelete(z.id)} style={{ position: 'absolute', left: 10, bottom: 10 }} />
          <div className="zone-resize" aria-label="Redimensionar zona" onPointerDown={resize} />
        </>
      )}
    </div>
  );
});
