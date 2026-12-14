// Motor do jogo. É puro (sem DOM): o mesmo código roda no playtest do editor e no jogo exportado.
// O renderizador só desenha o que o motor devolve.

import type { Assign, BgTransition, Command, Cond, CurtainKind, FxKind, L10n, Project, Scene, Value } from './types';

export interface SpriteView { char: string; expression: string; x: number; y: number; scale: number }
export interface View {
  bg: string | null;
  sprites: SpriteView[];
  music: string | null;
  ambient: string | null;
  faded: boolean;
}
export type Vars = Record<string, Value>; // por id da variável
export interface GameState { scene: string; index: number; vars: Vars; view: View }

export type Effect =
  | { k: 'bg'; asset: string | null; transition: BgTransition; duration: number }
  | { k: 'audio'; channel: 'music' | 'ambient'; fade: number }
  | { k: 'sfx'; asset: string }
  | { k: 'fx'; effect: FxKind; duration: number };

export type Block =
  | { type: 'say'; who: string | null; text: L10n }
  | { type: 'choice'; options: { index: number; text: L10n }[] }
  | { type: 'curtain'; kind: CurtainKind; duration: number }
  | { type: 'end' }
  | { type: 'error'; message: string };

export interface StepResult {
  block: Block;
  effects: Effect[];
  /** Pendências encontradas no caminho (destino, personagem ou mídia sem escolher). */
  warnings: string[];
}

const clone = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

export const emptyView = (): View => ({ bg: null, sprites: [], music: null, ambient: null, faded: false });

export function evalCond(c: Cond, vars: Vars): boolean {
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

export function applyAssign(vars: Vars, a: Assign): void {
  const cur = vars[a.var];
  const val = a.value;
  switch (a.op) {
    case '=': vars[a.var] = clone(val as Value); break;
    case 'toggle': vars[a.var] = !cur; break;
    case '+=':
      if (Array.isArray(cur)) vars[a.var] = cur.includes(String(val)) ? cur : [...cur, String(val ?? '')];
      else vars[a.var] = Number(cur ?? 0) + Number(val ?? 0);
      break;
    case '-=':
      if (Array.isArray(cur)) vars[a.var] = cur.filter((x) => x !== String(val ?? ''));
      else vars[a.var] = Number(cur ?? 0) - Number(val ?? 0);
      break;
  }
}

/** Aplica o que só muda visual/áudio. Devolve true se tratou o comando. */
function applyViewCommand(view: View, c: Command, effects: Effect[], warn: (m: string) => void): boolean {
  switch (c.t) {
    case 'bg':
      if (!c.asset) warn('Um “trocar fundo” está sem imagem.');
      view.bg = c.asset;
      effects.push({ k: 'bg', asset: c.asset, transition: c.transition, duration: c.duration });
      return true;
    case 'show': {
      if (!c.char) { warn('Um “mostrar personagem” está sem personagem.'); return true; }
      const s: SpriteView = { char: c.char, expression: c.expression, x: c.x, y: c.y, scale: c.scale };
      const i = view.sprites.findIndex((p) => p.char === c.char);
      if (i >= 0) view.sprites[i] = s; else view.sprites.push(s);
      return true;
    }
    case 'hide':
      view.sprites = view.sprites.filter((p) => p.char !== c.char);
      return true;
    case 'expr': {
      if (!c.char) { warn('Um “trocar expressão” está sem personagem.'); return true; }
      const s = view.sprites.find((p) => p.char === c.char);
      if (s) s.expression = c.expression;
      else view.sprites.push({ char: c.char, expression: c.expression, x: 50, y: 0, scale: 1 });
      return true;
    }
    case 'music':
    case 'ambient':
      if (c.action === 'play' && !c.asset) warn(`Um comando de ${c.t === 'music' ? 'música' : 'som ambiente'} está sem áudio.`);
      view[c.t] = c.action === 'play' && c.asset ? c.asset : null;
      effects.push({ k: 'audio', channel: c.t, fade: c.fade });
      return true;
    case 'sfx':
      if (!c.asset) warn('Um efeito sonoro está sem áudio.');
      else effects.push({ k: 'sfx', asset: c.asset });
      return true;
    case 'fx':
      if (c.effect === 'fade-out') view.faded = true;
      if (c.effect === 'fade-in') view.faded = false;
      effects.push({ k: 'fx', effect: c.effect, duration: c.duration });
      return true;
    default:
      return false;
  }
}

export class Engine {
  private scenes = new Map<string, Scene>();
  state: GameState;

  constructor(public project: Project, state?: GameState) {
    for (const s of project.scenes) this.scenes.set(s.id, s);
    this.state = state ? clone(state) : Engine.initialState(project);
  }

  static initialVars(project: Project): Vars {
    const vars: Vars = {};
    for (const v of project.variables) vars[v.id] = clone(v.initial);
    return vars;
  }
  static initialState(project: Project, sceneId?: string, vars?: Vars): GameState {
    return { scene: sceneId ?? project.start, index: 0, vars: vars ? clone(vars) : Engine.initialVars(project), view: emptyView() };
  }

  private jump(id: string): boolean {
    if (!id || !this.scenes.has(id)) return false;
    this.state.scene = id;
    this.state.index = 0;
    return true;
  }
  private sceneName = (id: string) => this.scenes.get(id)?.name || 'sem nome';

  /** Executa comandos até chegar em um que precisa do jogador. Não avança além dele. */
  run(): StepResult {
    const effects: Effect[] = [];
    const warnings: string[] = [];
    const st = this.state;
    const warn = (m: string) => warnings.push(`Cena “${this.sceneName(st.scene)}”: ${m}`);
    const done = (block: Block): StepResult => ({ block, effects, warnings });
    for (let guard = 0; guard < 20000; guard++) {
      const scene = this.scenes.get(st.scene);
      if (!scene) return done({ type: 'error', message: 'A cena não existe mais.' });
      const c = scene.commands[st.index];
      if (!c) return done({ type: 'end' });
      switch (c.t) {
        case 'say':
          if (c.who === '') warn('uma fala está sem personagem.');
          return done({ type: 'say', who: c.who, text: c.text });
        case 'choice': {
          const vis = c.options.map((o, index) => ({ o, index })).filter(({ o }) => !o.if || evalCond(o.if, st.vars));
          if (vis.length === 0) { st.index++; break; }
          return done({ type: 'choice', options: vis.map(({ o, index }) => ({ index, text: o.text })) });
        }
        case 'curtain': return done({ type: 'curtain', kind: c.kind, duration: c.duration });
        case 'end': return done({ type: 'end' });
        case 'set':
          if (!c.assign.var) warn('um “definir variável” está sem variável.');
          else applyAssign(st.vars, c.assign);
          st.index++;
          break;
        case 'goto':
          if (!this.jump(c.scene)) { warn('um “ir para” está sem cena de destino.'); st.index++; }
          break;
        case 'if': {
          const target = evalCond(c.cond, st.vars) ? c.then : c.else;
          if (target === null) st.index++;
          else if (!this.jump(target)) { warn('uma condição leva a uma cena que não foi escolhida.'); st.index++; }
          break;
        }
        default:
          applyViewCommand(st.view, c, effects, warn);
          st.index++;
      }
    }
    return done({ type: 'error', message: 'A história volta para si mesma sem nenhuma fala ou escolha (laço infinito).' });
  }

  /** Passa da fala (ou cortina) atual para o próximo comando. */
  advance() {
    this.state.index++;
  }

  /** Aplica a opção escolhida (índice original) e vai para o destino. Devolve aviso se o destino faltava. */
  choose(optionIndex: number): string | null {
    const c = this.scenes.get(this.state.scene)?.commands[this.state.index];
    if (!c || c.t !== 'choice') throw new Error('Não há escolha pendente.');
    const opt = c.options[optionIndex];
    if (!opt) throw new Error('Opção inválida.');
    for (const a of opt.set ?? []) if (a.var) applyAssign(this.state.vars, a);
    if (this.jump(opt.goto)) return null;
    this.state.index++;
    return `Cena “${this.sceneName(this.state.scene)}”: uma opção da escolha está sem cena de destino.`;
  }
}
