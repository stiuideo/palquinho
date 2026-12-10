import { memo } from 'react';
import { NODE_W } from '../../shared/scenes';
import type { Scene } from '../../shared/types';
import { useDrag } from './useDrag';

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
  onLinkStart: (id: string, e: React.PointerEvent) => void;
}

/** Um nó de cena no mapa: arrastar move, clicar seleciona, o círculo → liga a outra cena. */
export const SceneNode = memo(function SceneNode(props: Props) {
  const { scene, x, y, zoom, isStart, selected, onSelect, onDrag, onDrop, onLinkStart } = props;
  const n = scene.commands.length;
  const isEnd = scene.commands.some((c) => c.t === 'end');
  const sub = `${n} ${n === 1 ? 'comando' : 'comandos'}${isStart ? ' · início' : ''}${isEnd ? ' · final' : ''}`;

  const onPointerDown = useDrag({
    zoom,
    onPress: () => onSelect(scene.id),
    onMove: (dx, dy) => onDrag(scene.id, scene.x + dx, scene.y + dy),
    onEnd: (dx, dy, moved) => onDrop(scene.id, scene.x + (moved ? dx : 0), scene.y + (moved ? dy : 0)),
  });

  return (
    <div
      className="pc scene-node"
      role="button"
      tabIndex={0}
      aria-label={`Cena ${scene.name}`}
      aria-pressed={selected}
      style={{ left: x, top: y, width: NODE_W, ['--bg' as string]: scene.color }}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelect(scene.id)}
      onPointerDown={onPointerDown}
    >
      <b className="scene-name">{scene.name || 'sem nome'}</b>
      <br />
      <span className="scene-sub">{sub}</span>
      <div className="link-handle" role="button" aria-label={`Ligar ${scene.name} a outra cena`}
        title="Arraste até outra cena para ligar" onPointerDown={(e) => onLinkStart(scene.id, e)}>→</div>
    </div>
  );
});
