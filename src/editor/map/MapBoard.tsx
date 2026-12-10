import { useCallback, useEffect, useRef, useState } from 'react';
import { addScene, NODE_H, NODE_W, updateScene } from '../../shared/scenes';
import { editor, useEditor } from '../store';
import { SceneNode } from './SceneNode';
import { fitView, START_VIEW, toWorld, zoomAt, type View } from './view';

/** O quadro do mapa: grade de pontos, cenas, arrastar o quadro e zoom. */
export function MapBoard() {
  const project = useEditor((s) => s.project)!;
  const selected = useEditor((s) => s.selectedScene);
  const board = useRef<HTMLElement>(null);
  const [view, setView] = useState<View>(START_VIEW);
  const [panning, setPanning] = useState(false);
  // Posição provisória da cena sendo arrastada (só vira edição do projeto ao soltar).
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);

  const size = () => ({ W: board.current?.clientWidth ?? 800, H: board.current?.clientHeight ?? 600 });

  // Roda do mouse: zoom na direção do ponteiro. (Listener próprio para poder impedir a rolagem da página.)
  useEffect(() => {
    const el = board.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const d = Math.max(-100, Math.min(100, e.deltaY));
      setView((v) => zoomAt(v, e.clientX - r.left, e.clientY - r.top, v.z * Math.exp(-d * 0.0015)));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // Botão do meio arrasta o quadro; clique no vazio tira a seleção.
  const onPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button === 0 && e.target === e.currentTarget) editor.select(null);
    if (e.button !== 1) return;
    e.preventDefault();
    const sx = e.clientX, sy = e.clientY, v0 = view;
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    setPanning(true);
    const move = (ev: PointerEvent) => setView({ z: v0.z, x: v0.x + ev.clientX - sx, y: v0.y + ev.clientY - sy });
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      setPanning(false);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
  };

  const zoomBy = (f: number) => {
    const { W, H } = size();
    setView((v) => zoomAt(v, W / 2, H / 2, v.z * f));
  };
  const fit = () => {
    const { W, H } = size();
    setView(fitView(project.scenes.map((s) => [s.x, s.y, s.x + NODE_W, s.y + NODE_H]), W, H));
  };
  const onAddScene = () => {
    const { W, H } = size();
    const c = toWorld(view, W / 2, H / 2);
    let id = '';
    editor.edit((p) => {
      const r = addScene(p, c.x, c.y);
      id = r.id;
      return r.project;
    });
    editor.select(id);
  };

  const onSelect = useCallback((id: string) => editor.select(id), []);
  const onDrag = useCallback((id: string, x: number, y: number) => setDrag({ id, x, y }), []);
  const onDrop = useCallback((id: string, x: number, y: number) => {
    setDrag(null);
    editor.edit((p) => {
      const s = p.scenes.find((sc) => sc.id === id);
      return s && (s.x !== x || s.y !== y) ? updateScene(p, id, { x, y }) : p;
    });
  }, []);

  const dot = Math.max(1, 1.5 * view.z).toFixed(2);
  const grid = (22 * view.z).toFixed(2);

  return (
    <section
      ref={board}
      className="board"
      aria-label="Mapa de cenas"
      onPointerDown={onPointerDown}
      onAuxClick={(e) => e.preventDefault()}
      style={{
        backgroundImage: `radial-gradient(var(--grade) ${dot}px, transparent ${dot}px)`,
        backgroundSize: `${grid}px ${grid}px`,
        backgroundPosition: `${view.x.toFixed(1)}px ${view.y.toFixed(1)}px`,
        cursor: panning ? 'grabbing' : 'default',
      }}
    >
      <div className="world" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})` }}>
        {project.scenes.map((s) => {
          const d = drag?.id === s.id ? drag : null;
          return (
            <SceneNode key={s.id} scene={s} x={d ? d.x : s.x} y={d ? d.y : s.y} zoom={view.z}
              isStart={s.id === project.start} selected={s.id === selected}
              onSelect={onSelect} onDrag={onDrag} onDrop={onDrop} />
          );
        })}
      </div>

      <div className="board-tools">
        <button className="b" onClick={onAddScene}>+ Cena</button>
      </div>
      <div className="board-help">Arraste as cenas para organizar · botão do meio arrasta o quadro · roda do mouse dá zoom</div>
      <div className="zoom-box">
        <button className="mini" aria-label="Diminuir zoom" onClick={() => zoomBy(1 / 1.2)}>−</button>
        <button className="mini" title="Voltar a 100%" data-testid="zoom" onClick={() => setView(START_VIEW)} style={{ minWidth: 52 }}>
          {Math.round(view.z * 100)}%
        </button>
        <button className="mini" aria-label="Aumentar zoom" onClick={() => zoomBy(1.2)}>+</button>
        <button className="mini" onClick={fit}>Ajustar à tela</button>
      </div>
    </section>
  );
}
