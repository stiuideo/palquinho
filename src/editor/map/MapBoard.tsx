import { useCallback, useEffect, useRef, useState } from 'react';
import { addNote, addZone, deleteNote, deleteZone, updateNote, updateZone } from '../../shared/board';
import {
  addGotoLink, addScene, freeSpotFor, linkPairs, NODE_H, NODE_W, removeLink, updateScene, type LinkPair, type Rect,
} from '../../shared/scenes';
import type { Note, Zone } from '../../shared/types';
import { editor, useEditor } from '../store';
import { ask, notify } from '../ui/feedback';
import { Edges } from './Edges';
import { noteHeight, noteSize, type Pt } from './geometry';
import { NoteItem } from './NoteItem';
import { SceneNode } from './SceneNode';
import { fitView, START_VIEW, toWorld, zoomAt, type View } from './view';
import { ZoneItem, type Box } from './ZoneItem';

/** Item do quadro selecionado (a cena selecionada fica no estado do editor). */
type MapSel = { kind: 'note' | 'zone' | 'edge'; id: string } | null;
/** Posição/tamanho provisório do item sendo arrastado: só vira edição do projeto ao soltar. */
type Drag = { kind: 'scene' | 'note' | 'zone'; id: string; x: number; y: number; w?: number; h?: number } | null;

const ask2 = (title: string, message: string) =>
  ask({ title, message, buttons: [{ label: 'Cancelar', value: 'cancel' }, { label: 'Excluir', value: 'delete', color: 'var(--coral)' }] });

/** O quadro do mapa: grade de pontos, zonas, setas, cenas e comentários; arrastar o quadro e zoom. */
export function MapBoard() {
  const project = useEditor((s) => s.project)!;
  const selectedScene = useEditor((s) => s.selectedScene);
  const board = useRef<HTMLElement>(null);
  const [view, setView] = useState<View>(START_VIEW);
  const [panning, setPanning] = useState(false);
  const [sel, setSel] = useState<MapSel>(null);
  const [drag, setDrag] = useState<Drag>(null);
  const [linking, setLinking] = useState<{ from: string; a: Pt; b: Pt } | null>(null);
  const [focusNote, setFocusNote] = useState<string | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;

  const size = () => ({ W: board.current?.clientWidth ?? 800, H: board.current?.clientHeight ?? 600 });
  /** Ponto do mapa debaixo do ponteiro. */
  const worldAt = (clientX: number, clientY: number) => {
    const r = board.current!.getBoundingClientRect();
    return toWorld(viewRef.current, clientX - r.left, clientY - r.top);
  };
  const center = () => {
    const { W, H } = size();
    return toWorld(view, W / 2, H / 2);
  };
  const posOf = (id: string): Pt | undefined => {
    if (drag?.kind === 'scene' && drag.id === id) return drag;
    return project.scenes.find((s) => s.id === id);
  };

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
    if (e.button === 0 && e.target === e.currentTarget) {
      editor.select(null);
      setSel(null);
    }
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

  // ---------- zoom ----------
  const zoomBy = (f: number) => {
    const { W, H } = size();
    setView((v) => zoomAt(v, W / 2, H / 2, v.z * f));
  };
  const fit = () => {
    const { W, H } = size();
    const boxes: [number, number, number, number][] = [
      ...project.scenes.map((s): [number, number, number, number] => [s.x, s.y, s.x + NODE_W, s.y + NODE_H]),
      ...project.notes.map((n): [number, number, number, number] => {
        const d = noteSize(n.text);
        return [n.x, n.y, n.x + d.w, n.y + noteHeight(d.rows)];
      }),
      ...project.zones.map((z): [number, number, number, number] => [z.x, z.y, z.x + z.w, z.y + z.h]),
    ];
    setView(fitView(boxes, W, H));
  };

  // ---------- criar ----------
  const onAddScene = () => {
    const c = center();
    let id = '';
    editor.edit((p) => {
      const r = addScene(p, c.x, c.y);
      id = r.id;
      return r.project;
    });
    editor.select(id);
    setSel(null);
  };
  const onAddNote = () => {
    const c = center();
    let id = '';
    editor.edit((p) => {
      // Post-it novo num lugar livre: sem cobrir cenas nem outros comentários.
      const taken = [
        ...p.scenes.map((s): Rect => [s.x, s.y, NODE_W, NODE_H]),
        ...p.notes.map((n): Rect => { const d = noteSize(n.text); return [n.x, n.y, d.w, noteHeight(d.rows)]; }),
      ];
      const spot = freeSpotFor(taken, 130, noteHeight(1), c.x, c.y);
      const r = addNote(p, spot.x, spot.y);
      id = r.id;
      return r.project;
    });
    setSel({ kind: 'note', id });
    setFocusNote(id);
  };
  const onAddZone = () => {
    const c = center();
    let id = '';
    editor.edit((p) => {
      const r = addZone(p, c.x - 150, c.y - 100);
      id = r.id;
      return r.project;
    });
    setSel({ kind: 'zone', id });
  };

  // ---------- cenas ----------
  const onSelectScene = useCallback((id: string) => {
    editor.select(id);
    setSel(null);
  }, []);
  const onDragScene = useCallback((id: string, x: number, y: number) => setDrag({ kind: 'scene', id, x, y }), []);
  const onDropScene = useCallback((id: string, x: number, y: number) => {
    setDrag(null);
    editor.edit((p) => {
      const s = p.scenes.find((sc) => sc.id === id);
      return s && (s.x !== x || s.y !== y) ? updateScene(p, id, { x, y }) : p;
    });
  }, []);

  // ---------- ligações ----------
  const onLinkStart = useCallback((from: string, e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    editor.select(from);
    setSel(null);
    const s = editor.get().project!.scenes.find((x) => x.id === from)!;
    const a = { x: s.x + NODE_W, y: s.y + NODE_H / 2 };
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    setLinking({ from, a, b: a });
    const move = (ev: PointerEvent) => setLinking({ from, a, b: worldAt(ev.clientX, ev.clientY) });
    const up = (ev: PointerEvent) => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      setLinking(null);
      const p = editor.get().project!;
      const at = worldAt(ev.clientX, ev.clientY);
      const hit = p.scenes.find((t) => t.id !== from && at.x >= t.x && at.x <= t.x + NODE_W && at.y >= t.y && at.y <= t.y + NODE_H);
      if (!hit) return;
      if (linkPairs(p).some((l) => l.from === from && l.to === hit.id)) {
        notify('Essas cenas já estão ligadas.');
        return;
      }
      editor.edit((pr) => addGotoLink(pr, from, hit.id));
      notify(`Ligação criada: ${s.name} → ${hit.name}. O comando “Ir para” foi adicionado ao fim da cena.`);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
  }, []);
  const onRemoveLink = (l: LinkPair) => {
    editor.edit((p) => removeLink(p, l.from, l.to));
    setSel(null);
    notify('Ligação removida.');
  };

  // ---------- comentários ----------
  const onSelectNote = useCallback((id: string) => setSel({ kind: 'note', id }), []);
  const onDragNote = useCallback((id: string, x: number, y: number) => setDrag({ kind: 'note', id, x, y }), []);
  const onDropNote = useCallback((id: string, x: number, y: number) => {
    setDrag(null);
    editor.edit((p) => {
      const n = p.notes.find((o) => o.id === id);
      return n && (n.x !== x || n.y !== y) ? updateNote(p, id, { x, y }) : p;
    });
  }, []);
  const onChangeNote = useCallback((id: string, patch: Partial<Note>) => editor.edit((p) => updateNote(p, id, patch)), []);
  const onDeleteNote = useCallback(async (id: string) => {
    const n = editor.get().project!.notes.find((o) => o.id === id);
    const name = (n?.text.trim() || 'sem texto').slice(0, 30);
    if ((await ask2(`Excluir comentário “${name}”?`, 'O comentário sai do mapa. As cenas não são afetadas.')) !== 'delete') return;
    editor.edit((p) => deleteNote(p, id));
    setSel(null);
    notify('Comentário excluído.');
  }, []);

  // ---------- zonas ----------
  const onSelectZone = useCallback((id: string) => setSel({ kind: 'zone', id }), []);
  const onDragZone = useCallback((id: string, b: Box) => setDrag({ kind: 'zone', id, ...b }), []);
  const onDropZone = useCallback((id: string, b: Box) => {
    setDrag(null);
    editor.edit((p) => {
      const z = p.zones.find((o) => o.id === id);
      return z && (z.x !== b.x || z.y !== b.y || z.w !== b.w || z.h !== b.h) ? updateZone(p, id, b) : p;
    });
  }, []);
  const onChangeZone = useCallback((id: string, patch: Partial<Zone>) => editor.edit((p) => updateZone(p, id, patch)), []);
  const onDeleteZone = useCallback(async (id: string) => {
    const z = editor.get().project!.zones.find((o) => o.id === id);
    const name = z?.title.trim() || 'sem nome';
    if ((await ask2(`Excluir zona “${name}”?`, 'A zona sai do mapa. As cenas que estavam dentro dela continuam onde estão.')) !== 'delete') return;
    editor.edit((p) => deleteZone(p, id));
    setSel(null);
    notify('Zona excluída.');
  }, []);

  const nameOf = (id: string) => project.scenes.find((s) => s.id === id)?.name || 'sem nome';
  const dot = Math.max(1, 1.5 * view.z).toFixed(2);
  const grid = (22 * view.z).toFixed(2);
  const dragOf = (kind: 'scene' | 'note' | 'zone', id: string) => (drag?.kind === kind && drag.id === id ? drag : null);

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
        {project.zones.map((z) => {
          const d = dragOf('zone', z.id);
          return (
            <ZoneItem key={z.id} zone={z} box={d ? { x: d.x, y: d.y, w: d.w!, h: d.h! } : z} zoom={view.z}
              selected={sel?.kind === 'zone' && sel.id === z.id} onSelect={onSelectZone} onDrag={onDragZone}
              onDrop={onDropZone} onChange={onChangeZone} onDelete={onDeleteZone} />
          );
        })}
        <Edges pairs={linkPairs(project)} posOf={posOf} nameOf={nameOf} selected={sel?.kind === 'edge' ? sel.id : null}
          onSelect={(id) => setSel({ kind: 'edge', id })} onRemove={onRemoveLink} />
        {project.scenes.map((s) => {
          const d = dragOf('scene', s.id);
          return (
            <SceneNode key={s.id} scene={s} x={d ? d.x : s.x} y={d ? d.y : s.y} zoom={view.z}
              isStart={s.id === project.start} selected={s.id === selectedScene && !sel}
              onSelect={onSelectScene} onDrag={onDragScene} onDrop={onDropScene} onLinkStart={onLinkStart} />
          );
        })}
        {project.notes.map((n) => {
          const d = dragOf('note', n.id);
          return (
            <NoteItem key={n.id} note={n} x={d ? d.x : n.x} y={d ? d.y : n.y} zoom={view.z}
              selected={sel?.kind === 'note' && sel.id === n.id} autoFocus={focusNote === n.id}
              onSelect={onSelectNote} onDrag={onDragNote} onDrop={onDropNote} onChange={onChangeNote} onDelete={onDeleteNote} />
          );
        })}
        {linking && (
          <svg className="edges linking" aria-hidden="true">
            <path d={`M${linking.a.x} ${linking.a.y}L${linking.b.x} ${linking.b.y}`} />
          </svg>
        )}
      </div>

      <div className="board-tools">
        <button className="b" onClick={onAddScene}>+ Cena</button>
        <button className="b" style={{ ['--bg' as string]: '#F2D88E' }} onClick={onAddNote}>+ Comentário</button>
        <button className="b" style={{ ['--bg' as string]: 'var(--salvia)' }} onClick={onAddZone}>+ Zona</button>
      </div>
      <div className="board-help">Arraste cenas, comentários e zonas para organizar · botão do meio arrasta o quadro · roda do mouse dá zoom</div>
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
