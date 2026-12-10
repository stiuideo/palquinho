// Motor do jogo. É puro (sem DOM): o mesmo código roda no playtest do editor
// e no jogo exportado. O renderizador (player) só desenha o que o motor devolve.

import type {
  Assign, BgTransition, Command, Cond, CurtainKind, FxKind, L10n, Project, Scene, Value,
} from './types';

export interface SpriteView {
  char: string;
  expression: string;
  x: number; // % da largura da tela (centro do sprite)
  y: number; // % da altura da tela (base do sprite, a partir de baixo)
  scale: number;
}
export interface View {
  bg: string | null;
  sprites: SpriteView[];
  music: string | null;
  ambient: string | null;
  faded: boolean;
}
export interface GameState {
  scene: string;
  index: number;
  vars: Record<string, Value>;
  view: View;
}

export type Effect =
  | { k: 'bg'; asset: string | null; transition: BgTransition; duration: number }
  | { k: 'audio'; channel: 'music' | 'ambient'; fade: number }
  | { k: 'sfx'; asset: string }
  | { k: 'fx'; effect: FxKind; duration: number };

export type Block =
  | { type: 'say'; who: string | null; text: L10n }
  | { type: 'choice'; options: { index: number; text: L10n }[] }
  | { type: 'curtain'; kind: CurtainKind; duration: number }
  | { type: 'end' };

export interface StepResult {
  block: Block;
  effects: Effect[];
}

const clone = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

export function emptyView(): View {
  return { bg: null, sprites: [], music: null, ambient: null, faded: false };
}

export function evalCond(c: Cond, vars: Record<string, Value>): boolean {
  if ('all' in c) return c.all.every((x) => evalCond(x, vars));
  if ('any' in c) return c.any.length === 0 || c.any.some((x) => evalCond(x, vars));
  if ('not' in c) return !evalCond(c.not, vars);
  const v = vars[c.var];
  switch (c.op) {
    case '==': return v === c.value;
    case '!=': return v !== c.value;
    case '>': return Number(v) > Number(c.value);
    case '>=': return Number(v) >= Number(c.value);
    case '<': return Number(v) < Number(c.value);
    case '<=': return Number(v) <= Number(c.value);
    case 'has': return Array.isArray(v) && v.includes(String(c.value));
    case '!has': return !(Array.isArray(v) && v.includes(String(c.value)));
  }
}

export function applyAssign(vars: Record<string, Value>, a: Assign): void {
  const cur = vars[a.var];
  switch (a.op) {
    case '=':
      vars[a.var] = clone(a.value as Value);
      break;
    case '+=':
      vars[a.var] = typeof cur === 'string' ? cur + String(a.value ?? '') : Number(cur ?? 0) + Number(a.value ?? 0);
      break;
    case '-=':
      vars[a.var] = Number(cur ?? 0) - Number(a.value ?? 0);
      break;
    case 'toggle':
      vars[a.var] = !cur;
      break;
    case 'push': {
      const list = Array.isArray(cur) ? [...cur] : [];
      list.push(String(a.value ?? ''));
      vars[a.var] = list;
      break;
    }
    case 'remove':
      vars[a.var] = Array.isArray(cur) ? cur.filter((x) => x !== String(a.value ?? '')) : [];
      break;
  }
}

/** Aplica ao View os comandos que só mudam o visual/áudio. Devolve true se tratou o comando. */
function applyViewCommand(view: View, c: Command, effects?: Effect[]): boolean {
  switch (c.t) {
    case 'bg':
      view.bg = c.asset;
      effects?.push({ k: 'bg', asset: c.asset, transition: c.transition, duration: c.duration });
      return true;
    case 'show': {
      const s: SpriteView = { char: c.char, expression: c.expression, x: c.x, y: c.y, scale: c.scale };
      const i = view.sprites.findIndex((p) => p.char === c.char);
      if (i >= 0) view.sprites[i] = s;
      else view.sprites.push(s);
      return true;
    }
    case 'hide':
      view.sprites = view.sprites.filter((p) => p.char !== c.char);
      return true;
    case 'expr': {
      const s = view.sprites.find((p) => p.char === c.char);
      if (s) s.expression = c.expression;
      else view.sprites.push({ char: c.char, expression: c.expression, x: 50, y: 0, scale: 1 });
      return true;
    }
    case 'music':
    case 'ambient': {
      view[c.t] = c.action === 'play' && c.asset ? c.asset : null;
      effects?.push({ k: 'audio', channel: c.t, fade: c.fade });
      return true;
    }
    case 'sfx':
      effects?.push({ k: 'sfx', asset: c.asset });
      return true;
    case 'fx':
      if (c.effect === 'fade-out') view.faded = true;
      if (c.effect === 'fade-in') view.faded = false;
      effects?.push({ k: 'fx', effect: c.effect, duration: c.duration });
      return true;
    default:
      return false;
  }
}

/** Visual da cena até o comando `upTo` (inclusive). Usado na pré-visualização do editor. */
export function viewAt(project: Project, sceneId: string, upTo: number): View {
  const view = emptyView();
  const scene = project.scenes.find((s) => s.id === sceneId);
  if (!scene) return view;
  for (let i = 0; i <= upTo && i < scene.commands.length; i++) applyViewCommand(view, scene.commands[i]);
  return view;
}

export function sceneLinks(scene: Scene): { to: string; kind: 'goto' | 'choice' | 'then' | 'else' }[] {
  const out: { to: string; kind: 'goto' | 'choice' | 'then' | 'else' }[] = [];
  for (const c of scene.commands) {
    if (c.t === 'goto') out.push({ to: c.scene, kind: 'goto' });
    else if (c.t === 'choice') c.options.forEach((o) => o.goto && out.push({ to: o.goto, kind: 'choice' }));
    else if (c.t === 'if') {
      if (c.then) out.push({ to: c.then, kind: 'then' });
      if (c.else) out.push({ to: c.else, kind: 'else' });
    }
  }
  return out;
}

export class Engine {
  private scenes = new Map<string, Scene>();
  state: GameState;

  constructor(public project: Project, state?: GameState) {
    for (const s of project.scenes) this.scenes.set(s.id, s);
    this.state = state ? clone(state) : Engine.initialState(project);
  }

  static initialVars(project: Project): Record<string, Value> {
    const vars: Record<string, Value> = {};
    for (const v of project.variables) vars[v.name] = clone(v.initial);
    return vars;
  }

  static initialState(project: Project, sceneId?: string, vars?: Record<string, Value>): GameState {
    return {
      scene: sceneId ?? project.start,
      index: 0,
      vars: vars ? clone(vars) : Engine.initialVars(project),
      view: emptyView(),
    };
  }

  private scene(): Scene {
    const s = this.scenes.get(this.state.scene);
    if (!s) throw new Error(`Cena não encontrada: ${this.state.scene}`);
    return s;
  }

  private jump(id: string) {
    if (!this.scenes.has(id)) throw new Error(`Cena de destino não encontrada: ${id}`);
    this.state.scene = id;
    this.state.index = 0;
  }

  private visibleOptions(c: Extract<Command, { t: 'choice' }>) {
    return c.options
      .map((o, index) => ({ o, index }))
      .filter(({ o }) => !o.if || evalCond(o.if, this.state.vars));
  }

  /** Executa comandos até chegar em um que precisa de ação do jogador. Não avança além dele. */
  run(): StepResult {
    const effects: Effect[] = [];
    const st = this.state;
    for (let guard = 0; guard < 20000; guard++) {
      const c = this.scene().commands[st.index];
      if (!c) return { block: { type: 'end' }, effects };
      switch (c.t) {
        case 'say':
          return { block: { type: 'say', who: c.who, text: c.text }, effects };
        case 'choice': {
          const vis = this.visibleOptions(c);
          if (vis.length === 0) {
            st.index++;
            break;
          }
          return { block: { type: 'choice', options: vis.map(({ o, index }) => ({ index, text: o.text })) }, effects };
        }
        case 'curtain':
          return { block: { type: 'curtain', kind: c.kind, duration: c.duration }, effects };
        case 'end':
          return { block: { type: 'end' }, effects };
        case 'set':
          applyAssign(st.vars, c.assign);
          st.index++;
          break;
        case 'goto':
          this.jump(c.scene);
          break;
        case 'if': {
          const target = evalCond(c.cond, st.vars) ? c.then : c.else;
          if (target) this.jump(target);
          else st.index++;
          break;
        }
        default:
          applyViewCommand(st.view, c, effects);
          st.index++;
      }
    }
    throw new Error('Possível laço infinito: a história volta para si mesma sem nenhuma fala ou escolha.');
  }

  /** Passa da fala (ou cortina) atual para o próximo comando. */
  advance() {
    this.state.index++;
  }

  /** Aplica a opção escolhida (índice original) e vai para a cena de destino. */
  choose(optionIndex: number) {
    const c = this.scene().commands[this.state.index];
    if (!c || c.t !== 'choice') throw new Error('Não há escolha pendente.');
    const opt = c.options[optionIndex];
    if (!opt) throw new Error('Opção inválida.');
    for (const a of opt.set ?? []) applyAssign(this.state.vars, a);
    this.jump(opt.goto);
  }
}
