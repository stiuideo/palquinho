import React, { useRef } from 'react';
import type { Project, Scene } from '../shared/types';
import { viewAt } from '../shared/engine';
import { bridge } from './bridge';

export const assetUrl = (p: Project, id?: string | null) => {
  const a = id ? p.assets.find((x) => x.id === id) : undefined;
  return a ? bridge.mediaUrl(a.file) : '';
};

interface Props {
  p: Project;
  scene: Scene;
  /** Índice do comando selecionado (a prévia mostra o palco até ele). */
  idx: number;
  edit: (fn: (d: Project) => void, key?: string) => void;
}

/** Palco em miniatura. Arraste um sprite para posicioná-lo (posição em % da tela). */
export function StagePreview({ p, scene, idx, edit }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ char: string; sx: number; sy: number; ox: number; oy: number; at: number } | null>(null);
  const view = viewAt(p, scene.id, idx);
  const bg = assetUrl(p, view.bg);
  const cmd = scene.commands[idx];
  const speaker = cmd?.t === 'say' ? p.characters.find((c) => c.id === cmd.who) : undefined;
  const lang = p.defaultLanguage;

  // Último comando "mostrar" deste personagem até a posição atual: é ele que o arrasto altera.
  const showIndex = (char: string) => {
    for (let i = Math.min(idx, scene.commands.length - 1); i >= 0; i--) {
      const c = scene.commands[i];
      if (c.t === 'show' && c.char === char) return i;
    }
    return -1;
  };

  const down = (e: React.PointerEvent, char: string, x: number, y: number) => {
    const at = showIndex(char);
    if (at < 0) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { char, sx: e.clientX, sy: e.clientY, ox: x, oy: y, at };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    const box = ref.current?.getBoundingClientRect();
    if (!d || !box) return;
    const x = Math.round(Math.min(120, Math.max(-20, d.ox + ((e.clientX - d.sx) / box.width) * 100)) * 10) / 10;
    const y = Math.round(Math.min(100, Math.max(-20, d.oy - ((e.clientY - d.sy) / box.height) * 100)) * 10) / 10;
    edit((draft) => {
      const s = draft.scenes.find((q) => q.id === scene.id);
      const c = s?.commands[d.at];
      if (c && c.t === 'show') {
        c.x = x;
        c.y = y;
      }
    }, 'drag:' + d.char);
  };
  const up = () => {
    drag.current = null;
  };

  return (
    <div className="stage-prev" ref={ref} onPointerMove={move} onPointerUp={up} data-testid="stage-preview">
      <div className="bgimg" style={{ backgroundImage: bg ? `url("${bg}")` : 'none' }} />
      {view.sprites.map((s) => {
        const ch = p.characters.find((c) => c.id === s.char);
        const aId = ch?.sprites.find((x) => x.expression === s.expression)?.asset ?? ch?.sprites[0]?.asset;
        const u = assetUrl(p, aId);
        const style: React.CSSProperties = { left: `${s.x}%`, bottom: `${s.y}%`, height: `${80 * s.scale}%` };
        return u ? (
          <img key={s.char} className="spr" src={u} style={style} draggable={false} data-char={s.char} onPointerDown={(e) => down(e, s.char, s.x, s.y)} />
        ) : (
          <div key={s.char} className="spr ph" style={{ ...style, background: ch?.color ?? '#bbb' }} data-char={s.char} onPointerDown={(e) => down(e, s.char, s.x, s.y)}>
            {ch?.name ?? '?'}
          </div>
        );
      })}
      {cmd?.t === 'say' && (
        <div className="caption">
          {speaker && <b style={{ color: speaker.color }}>{speaker.name}: </b>}
          {cmd.text[lang] ?? ''}
        </div>
      )}
    </div>
  );
}
