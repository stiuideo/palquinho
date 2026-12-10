import { memo, useEffect, useRef } from 'react';
import { NOTE_COLORS } from '../../shared/board';
import type { Note } from '../../shared/types';
import { noteSize } from './geometry';
import { Swatches } from './Swatches';
import { useDrag } from './useDrag';

interface Props {
  note: Note;
  x: number;
  y: number;
  zoom: number;
  selected: boolean;
  autoFocus: boolean;
  onSelect: (id: string) => void;
  onDrag: (id: string, x: number, y: number) => void;
  onDrop: (id: string, x: number, y: number) => void;
  onChange: (id: string, patch: Partial<Note>) => void;
  onDelete: (id: string) => void;
}

/** Comentário: post-it que cresce conforme o texto. Arraste pela borda; clique no texto para escrever. */
export const NoteItem = memo(function NoteItem(props: Props) {
  const { note, x, y, zoom, selected, autoFocus, onSelect, onDrag, onDrop, onChange, onDelete } = props;
  const { w, rows } = noteSize(note.text);
  const text = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (autoFocus) text.current?.focus();
  }, [autoFocus]);

  const drag = useDrag({
    zoom,
    onPress: () => onSelect(note.id),
    onMove: (dx, dy) => onDrag(note.id, note.x + dx, note.y + dy),
    onEnd: (dx, dy, moved) => onDrop(note.id, note.x + (moved ? dx : 0), note.y + (moved ? dy : 0)),
  });

  return (
    <div className={`note ${selected ? 'is-selected' : ''}`} style={{ left: x, top: y, width: w, background: note.color }}
      onPointerDown={(e) => {
        // No texto, o clique serve para escrever: só seleciona.
        if (e.target instanceof HTMLTextAreaElement) onSelect(note.id);
        else if (!(e.target instanceof HTMLButtonElement)) drag(e);
        e.stopPropagation();
      }}>
      {selected && (
        <Swatches colors={NOTE_COLORS} current={note.color} onPick={(c) => onChange(note.id, { color: c })}
          onDelete={() => onDelete(note.id)} style={{ position: 'absolute', left: 0, bottom: 'calc(100% + 10px)' }} />
      )}
      <textarea ref={text} aria-label="Texto do comentário" placeholder="Escreva aqui…" rows={rows} value={note.text}
        onChange={(e) => onChange(note.id, { text: e.target.value })} />
    </div>
  );
});
