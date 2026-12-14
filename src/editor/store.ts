// Estado do editor: o projeto aberto, a pasta dele e se há alterações não salvas.
// Toda mudança no projeto passa por edit(), que cria um projeto novo (imutável).
// Por isso o desfazer/refazer é só guardar as versões anteriores do projeto.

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
  canUndo: boolean;
  canRedo: boolean;
  /** Muda a cada desfazer/refazer (o roteiro aberto se atualiza com isso). */
  historyRev: number;
  /** Muda a cada projeto aberto/fechado: o que era do projeto anterior não vale mais. */
  session: number;
}

/** Quantos passos o desfazer guarda. */
export const HISTORY_LIMIT = 100;
/** Digitação no mesmo campo com pausas menores que isto vira um passo só. */
const TYPING_PAUSE_MS = 1500;

/** O campo de texto em foco, se houver (para juntar a digitação num passo só). */
function typingField(): Element | null {
  if (typeof document === 'undefined') return null;
  const el = document.activeElement;
  if (el instanceof HTMLTextAreaElement) return el;
  if (el instanceof HTMLInputElement && ['text', 'number', 'search', ''].includes(el.type)) return el;
  return null;
}

export type Tab = 'mapa' | 'elenco' | 'variaveis';

const empty: EditorState = { project: null, folder: null, dirty: false, selectedScene: null, tab: 'mapa', selectedVar: null, selectedChar: null, previewAt: null, focus: false, collapsed: new Set(), sceneMode: 'blocos', play: null, canUndo: false, canRedo: false, historyRev: 0, session: 0 };

class EditorStore {
  private state: EditorState = empty;
  private listeners = new Set<() => void>();
  private past: Project[] = [];
  private future: Project[] = [];
  /** A versão que está gravada na pasta. */
  private saved: Project | null = null;
  private lastField: Element | null = null;
  private lastAt = 0;

  get = () => this.state;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  private set(patch: Partial<EditorState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }

  private resetHistory(saved: Project | null) {
    this.past = [];
    this.future = [];
    this.saved = saved;
    this.lastField = null;
  }
  open(project: Project, folder: ProjectFolder) {
    this.resetHistory(project);
    this.set({ ...empty, session: this.state.session + 1, project, folder, selectedScene: project.start, collapsed: this.collapsedFor(project, project.start) });
  }
  close() {
    this.resetHistory(null);
    this.set({ ...empty, session: this.state.session + 1 });
  }
  edit(fn: (p: Project) => Project) {
    const p = this.state.project;
    if (!p) return;
    const next = fn(p);
    if (next === p) return;
    const field = typingField();
    const now = Date.now();
    const merge = field !== null && field === this.lastField && now - this.lastAt < TYPING_PAUSE_MS && this.past.length > 0;
    if (!merge) {
      this.past.push(p);
      if (this.past.length > HISTORY_LIMIT) this.past.shift();
    }
    this.lastField = field;
    this.lastAt = now;
    this.future = [];
    this.set({ project: next, dirty: next !== this.saved, canUndo: true, canRedo: false });
  }
  /** Fecha o passo atual: a próxima digitação começa um passo novo. */
  breakStep() {
    this.lastField = null;
  }
  undo() {
    const prev = this.past.pop();
    if (!prev || !this.state.project) return;
    this.future.push(this.state.project);
    this.jumpTo(prev);
  }
  redo() {
    const next = this.future.pop();
    if (!next || !this.state.project) return;
    this.past.push(this.state.project);
    this.jumpTo(next);
  }
  private jumpTo(project: Project) {
    this.lastField = null;
    const st = this.state;
    const has = <T extends { id: string }>(list: T[], id: string | null) => (id && list.some((x) => x.id === id) ? id : null);
    const scene = has(project.scenes, st.selectedScene);
    this.set({
      project, dirty: project !== this.saved, canUndo: this.past.length > 0, canRedo: this.future.length > 0,
      historyRev: st.historyRev + 1, previewAt: null,
      selectedScene: scene, focus: st.focus && scene !== null,
      selectedVar: has(project.variables, st.selectedVar), selectedChar: has(project.characters, st.selectedChar),
    });
  }
  /** Marca a versão gravada. Se o projeto mudou enquanto gravava, continua "não salvo". */
  markSaved(saved: Project) {
    this.saved = saved;
    this.set({ dirty: this.state.project !== saved });
  }
  /** Depois de "Salvar como": nova pasta e novo nome, mantendo o histórico. */
  moveTo(folder: ProjectFolder, name: string) {
    const rename = (p: Project) => ({ ...p, name });
    this.past = this.past.map(rename);
    this.future = this.future.map(rename);
    const project = rename(this.state.project!);
    this.saved = project;
    this.set({ folder, project, dirty: false });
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
