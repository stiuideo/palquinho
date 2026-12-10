// Comentários (post-its) e zonas (molduras) do quadro do mapa.
// São só organização visual: não afetam o jogo.

import type { Note, Project, Zone } from './types';
import { uid } from './util';

export const NOTE_COLORS = ['#F2D88E', '#F4B8C0', '#BFDCC4', '#B7D3E8', '#CFC5E6'];
export const ZONE_COLORS = ['#8DB596', '#7FA8C9', '#E59AA4', '#A99BC9', '#D8CDB4'];
export const ZONE_MIN_W = 200;
export const ZONE_MIN_H = 120;

export function addNote(p: Project, x: number, y: number): { project: Project; id: string } {
  const note: Note = { id: uid('n_'), x: Math.round(x), y: Math.round(y), text: '', color: NOTE_COLORS[0]! };
  return { project: { ...p, notes: [...p.notes, note] }, id: note.id };
}
export function updateNote(p: Project, id: string, patch: Partial<Omit<Note, 'id'>>): Project {
  return { ...p, notes: p.notes.map((n) => (n.id === id ? { ...n, ...patch } : n)) };
}
export function deleteNote(p: Project, id: string): Project {
  return { ...p, notes: p.notes.filter((n) => n.id !== id) };
}

export function addZone(p: Project, x: number, y: number): { project: Project; id: string } {
  const zone: Zone = { id: uid('z_'), x: Math.round(x), y: Math.round(y), w: 300, h: 200, title: 'Nova zona', color: ZONE_COLORS[0]! };
  return { project: { ...p, zones: [...p.zones, zone] }, id: zone.id };
}
export function updateZone(p: Project, id: string, patch: Partial<Omit<Zone, 'id'>>): Project {
  const fix = (z: Zone): Zone => {
    const n = { ...z, ...patch };
    return { ...n, w: Math.max(ZONE_MIN_W, n.w), h: Math.max(ZONE_MIN_H, n.h) };
  };
  return { ...p, zones: p.zones.map((z) => (z.id === id ? fix(z) : z)) };
}
export function deleteZone(p: Project, id: string): Project {
  return { ...p, zones: p.zones.filter((z) => z.id !== id) };
}
