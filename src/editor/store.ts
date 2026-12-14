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
  /** Prévia do palco: índice do comando mostrado (null = até o último). */
  previewAt: number | null;
  /** Modo foco: a cena ocupa a tela toda. */
  focus: boolean;
  /** Ids dos comandos com o card recolhido. */
  collapsed: ReadonlySet<string>;
  /** Como os comandos da cena são editados. */
  sceneMode: 'blocos' | 'roteiro';
  /** Playtest aberto: de qual cena começou (null = fechado). */
  play: { from: string } | null;
}

export type Tab = 'mapa' | 'elenco' | 'variaveis';

const empty: EditorState = { project: null, folder: null, dirty: false, selectedScene: null, tab: 'mapa', selectedVar: null, selectedChar: null, previewAt: null, focus: false, collapsed: new Set(), sceneMode: 'blocos', play: null };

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
    this.set({ ...empty, project, folder, selectedScene: project.start, collapsed: this.collapsedFor(project, project.start) });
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
  /** Ao abrir uma cena, todos os comandos dela começam recolhidos (os novos nascem expandidos). */
  private collapsedFor(project: Project, sceneId: string | null, base: ReadonlySet<string> = new Set()): ReadonlySet<string> {
    const next = new Set(base);
    project.scenes.find((s) => s.id === sceneId)?.commands.forEach((c) => next.add(c.id));
    return next;
  }
  select(sceneId: string | null) {
    const { project, selectedScene, focus, collapsed } = this.state;
    if (sceneId === selectedScene) return;
    this.set({
      selectedScene: sceneId, previewAt: null, focus: focus && sceneId !== null,
      collapsed: project ? this.collapsedFor(project, sceneId, collapsed) : collapsed,
    });
  }
  setPreviewAt(i: number | null) {
    if (i !== this.state.previewAt) this.set({ previewAt: i });
  }
  toggleCollapsed(ids: string[], collapse?: boolean) {
    const next = new Set(this.state.collapsed);
    for (const id of ids) {
      const to = collapse ?? !next.has(id);
      if (to) next.add(id); else next.delete(id);
    }
    this.set({ collapsed: next });
  }
  setSceneMode(m: 'blocos' | 'roteiro') {
    if (m !== this.state.sceneMode) this.set({ sceneMode: m });
  }
  setPlay(play: { from: string } | null) {
    this.set({ play });
  }
  setFocus(on: boolean) {
    if (on !== this.state.focus) this.set({ focus: on });
  }
}

export const editor = new EditorStore();

/** Lê uma parte do estado e redesenha o componente só quando ela muda. */
export function useEditor<T>(pick: (s: EditorState) => T): T {
  return useSyncExternalStore(editor.subscribe, () => pick(editor.get()));
}
