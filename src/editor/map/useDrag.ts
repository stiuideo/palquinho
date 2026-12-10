import { useRef } from 'react';

interface DragOpts {
  /** Zoom atual: converte pixels da tela em pixels do mapa. */
  zoom: number;
  /** Chamado ao começar a apertar (antes de saber se vira arraste). */
  onPress?: () => void;
  /** Deslocamento no mapa desde o início, a cada movimento. */
  onMove: (dx: number, dy: number) => void;
  /** Ao soltar. `moved` é falso quando foi só um clique. */
  onEnd: (dx: number, dy: number, moved: boolean) => void;
}

/**
 * Arrastar com o botão esquerdo. Só vira arraste depois de 3 px,
 * para um clique trêmulo não mexer em nada. Devolve o onPointerDown.
 */
export function useDrag(opts: DragOpts) {
  const latest = useRef(opts);
  latest.current = opts;

  return (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    latest.current.onPress?.();
    const el = e.currentTarget, sx = e.clientX, sy = e.clientY;
    let moved = false;
    el.setPointerCapture(e.pointerId);
    const delta = (ev: PointerEvent) => {
      const z = latest.current.zoom;
      return [Math.round((ev.clientX - sx) / z), Math.round((ev.clientY - sy) / z)] as const;
    };
    const move = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 3) return;
      moved = true;
      latest.current.onMove(...delta(ev));
    };
    const end = (ev: PointerEvent) => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', end);
      el.removeEventListener('pointercancel', end);
      const [dx, dy] = ev.type === 'pointercancel' ? [0, 0] : delta(ev);
      latest.current.onEnd(dx, dy, moved && ev.type !== 'pointercancel');
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  };
}
