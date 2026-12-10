import { useSyncExternalStore } from 'react';
import type { Project } from '../shared/types';

/** Guarda o projeto aberto, com desfazer/refazer. Cada edição cria uma cópia nova (imutável). */
export class Store {
  project: Project | null = null;
  dirty = false;
  private undoStack: Project[] = [];
  private redoStack: Project[] = [];
  private listeners = new Set<() => void>();
  private lastKey = '';
  private lastAt = 0;
  private version = 0;

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getVersion = () => this.version;
  private emit() {
    this.version++;
    this.listeners.forEach((l) => l());
  }

  load(p: Project | null) {
    this.project = p;
    this.undoStack = [];
    this.redoStack = [];
    this.dirty = false;
    this.lastKey = '';
    this.emit();
  }
  markSaved() {
    this.dirty = false;
    this.emit();
  }

  /** `key` agrupa edições seguidas do mesmo campo em um único passo de desfazer. */
  edit(fn: (draft: Project) => void, key?: string) {
    if (!this.project) return;
    const next = structuredClone(this.project);
    fn(next);
    const now = Date.now();
    const merge = !!key && key === this.lastKey && now - this.lastAt < 1200;
    if (!merge) {
      this.undoStack.push(this.project);
      if (this.undoStack.length > 300) this.undoStack.shift();
    }
    this.lastKey = key ?? '';
    this.lastAt = now;
    this.redoStack = [];
    this.project = next;
    this.dirty = true;
    this.emit();
  }
  undo() {
    const prev = this.undoStack.pop();
    if (!prev || !this.project) return;
    this.redoStack.push(this.project);
    this.project = prev;
    this.dirty = true;
    this.lastKey = '';
    this.emit();
  }
  redo() {
    const nxt = this.redoStack.pop();
    if (!nxt || !this.project) return;
    this.undoStack.push(this.project);
    this.project = nxt;
    this.dirty = true;
    this.lastKey = '';
    this.emit();
  }
  get canUndo() {
    return this.undoStack.length > 0;
  }
  get canRedo() {
    return this.redoStack.length > 0;
  }
}

export const store = new Store();
export function useStore() {
  useSyncExternalStore(store.subscribe, store.getVersion);
  return store;
}
