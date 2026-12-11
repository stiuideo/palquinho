// Estado do editor: o projeto aberto, a pasta dele e se há alterações não salvas.
// Toda mudança no projeto passa por edit(), que cria um projeto novo (imutável).
// Isso deixa o desfazer/refazer (fatia 7) simples de encaixar aqui depois.

import { useSyncExternalStore } from 'react';
import type { Project } from '../shared/types';
import type { ProjectFolder } from './folder';

export interface EditorState {
  project: Project | null;
  folder: ProjectFolder | null;
  dirty: boolean;
  /** Cena selecionada no mapa. */
  selectedScene: string | null;
  /** Aba aberta e o item selecionado em cada lista. */
  tab: Tab;
  selectedVar: string | null;
  selectedChar: string | null;
}

export type Tab = 'mapa' | 'elenco' | 'variaveis';

const empty: EditorState = { project: null, folder: null, dirty: false, selectedScene: null, tab: 'mapa', selectedVar: null, selectedChar: null };

class EditorStore {
  private state: EditorState = empty;
  private listeners = new Set<() => void>();

  get = () => this.state;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  private set(patch: Partial<EditorState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }

  open(project: Project, folder: ProjectFolder) {
    this.set({ ...empty, project, folder, selectedScene: project.start });
  }
  close() {
    this.set(empty);
  }
  edit(fn: (p: Project) => Project) {
    const p = this.state.project;
    if (!p) return;
    const next = fn(p);
    if (next !== p) this.set({ project: next, dirty: true });
  }
  /** Marca como salvo, mas só se o projeto não mudou enquanto gravava. */
  markSaved(saved: Project) {
    if (this.state.project === saved) this.set({ dirty: false });
  }
  setTab(tab: Tab) {
    if (tab !== this.state.tab) this.set({ tab });
  }
  selectVar(id: string | null) {
    if (id !== this.state.selectedVar) this.set({ selectedVar: id });
  }
  selectChar(id: string | null) {
    if (id !== this.state.selectedChar) this.set({ selectedChar: id });
  }
  select(sceneId: string | null) {
    if (sceneId !== this.state.selectedScene) this.set({ selectedScene: sceneId });
  }
}

export const editor = new EditorStore();

/** Lê uma parte do estado e redesenha o componente só quando ela muda. */
export function useEditor<T>(pick: (s: EditorState) => T): T {
  return useSyncExternalStore(editor.subscribe, () => pick(editor.get()));
}
