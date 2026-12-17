// Tela do jogo do jogador, sem React (fica leve no jogo exportado).
// Usa o motor puro (shared/engine) e só desenha o que ele devolve.
// O mesmo código roda no playtest do editor (mode 'playtest') e no jogo exportado (mode 'game').

import { Engine, type Block, type GameState, type StepResult, type Vars, type View } from '../shared/engine';
import type { L10n, Project } from '../shared/types';
import { GameAudio, type Resolve } from './audio';
import { AutoSave } from './save';

export interface PlayerOptions {
  project: Project;
  /** Id da mídia → endereço da imagem ou do áudio. */
  resolve: Resolve;
  /** 'game': menu inicial e salvamento automático. 'playtest': começa direto, sem salvar. */
  mode: 'game' | 'playtest';
  /** Playtest: cena onde começa. */
  from?: string;
  /** Jogo: onde guardar o progresso (localStorage). */
  storage?: Storage | null;
  /** A cada passo do jogo (o playtest mostra variáveis e avisos). */
  onStep?: (info: { block: Block; vars: Vars; warnings: string[] }) => void;
}
export interface Player {
  destroy(): void;
}

type Opt = { index: number; text: L10n };

function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent?: HTMLElement): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.className = cls;
  parent?.append(el);
  return el;
}

export function createPlayer(root: HTMLElement, o: PlayerOptions): Player {
  const { project } = o;
  const text = (t: L10n) => t[project.defaultLanguage] ?? Object.values(t)[0] ?? '';
  const audio = new GameAudio(o.resolve);
  const saves = o.mode === 'game' ? new AutoSave(project, o.storage ?? null) : null;
  let engine: Engine | null = null;
  let block: Block | null = null;
  let lastSay: Extract<Block, { type: 'say' }> | null = null;
  let timer = 0;
  let alive = true;

  root.classList.add('pq');
  root.replaceChildren();
  const stage = h('div', 'pq-stage', root);
  stage.tabIndex = -1; // recebe o foco ao começar, para o teclado avançar
  const bgLayer = h('div', 'pq-bgs', stage);
  const sprites = h('div', 'pq-sprites', stage);
  const choices = h('div', 'pq-choices', stage);
  const box = h('div', 'pq-box', stage);
  box.setAttribute('role', 'button');
  box.tabIndex = 0;
  box.setAttribute('aria-label', 'Avançar');
  const black = h('div', 'pq-black', stage);
  const curtain = h('div', 'pq-curtain', stage);
  const top = h('div', 'pq-top', stage);
  const menu = h('div', 'pq-menu', root);

  /** Põe a imagem quando o endereço chega (no editor ele vem de um arquivo, de forma assíncrona). */
  const setImage = (img: HTMLImageElement | HTMLElement, asset: string | null) => {
    if (!asset) return;
    void Promise.resolve(o.resolve(asset)).then((url) => {
      if (!url) return;
      if (img instanceof HTMLImageElement) img.src = url;
      else img.style.backgroundImage = `url("${url}")`;
    });
  };

  // ---------- desenho do palco ----------
  let shownBg: string | null | undefined;
  function drawBg(view: View, effect?: { transition: string; duration: number }) {
    if (view.bg === shownBg && !effect) return;
    shownBg = view.bg;
    const layer = h('div', 'pq-bg', bgLayer);
    setImage(layer, view.bg);
    if (effect && effect.transition !== 'cut' && effect.duration > 0) {
      layer.dataset.tr = effect.transition;
      layer.style.setProperty('--d', `${effect.duration}s`);
      setTimeout(() => { while (bgLayer.children.length > 1) bgLayer.firstElementChild!.remove(); }, effect.duration * 1000 + 50);
    } else {
      while (bgLayer.children.length > 1) bgLayer.firstElementChild!.remove();
    }
  }

  function drawSprites(view: View) {
    const keep = new Set<string>();
    for (const s of view.sprites) {
      const ch = project.characters.find((c) => c.id === s.char);
      if (!ch) continue;
      keep.add(ch.id);
      let el = sprites.querySelector<HTMLElement>(`[data-id="${CSS.escape(ch.id)}"]`);
      if (!el) {
        el = h('div', 'pq-sprite', sprites);
        el.dataset.id = ch.id;
        el.dataset.char = ch.name;
      }
      el.style.left = `${s.x}%`;
      el.style.bottom = `${s.y}%`;
      el.style.setProperty('--s', String(s.scale));
      if (el.dataset.expr !== s.expression || !el.firstChild) {
        el.dataset.expr = s.expression;
        el.replaceChildren();
        const asset = ch.sprites.find((x) => x.expression === s.expression)?.asset ?? null;
        if (asset) {
          const img = h('img', '', el);
          img.alt = ch.name;
          img.draggable = false;
          setImage(img, asset);
        } else {
          const ghost = h('div', 'pq-ghost', el); // personagem sem imagem: um recorte com o nome
          ghost.textContent = ch.name;
          ghost.style.background = ch.color;
        }
      }
    }
    for (const el of [...sprites.children] as HTMLElement[]) if (!keep.has(el.dataset.id!)) el.remove();
  }

  function drawBox(b: Block | null) {
    const say = b?.type === 'say' ? b : b?.type === 'choice' ? lastSay : null;
    const ended = b?.type === 'end' || b?.type === 'error';
    box.hidden = !say && !ended;
    box.dataset.waiting = String(b?.type === 'choice');
    box.replaceChildren();
    if (box.hidden) return;
    const body = h('div', 'pq-text');
    if (ended) {
      body.textContent = b.type === 'end' ? 'Fim.' : b.message;
    } else if (say) {
      const ch = say.who ? project.characters.find((c) => c.id === say.who) : null;
      if (ch) {
        const pic = h('div', 'pq-portrait', box);
        pic.style.background = ch.color;
        if (ch.portrait) {
          const img = h('img', '', pic);
          img.alt = '';
          setImage(img, ch.portrait);
        } else pic.textContent = ch.name.slice(0, 1).toUpperCase();
      }
      if (ch || say.who === '') {
        const tag = h('span', 'pq-tag', box);
        tag.textContent = ch ? ch.name : '…';
        if (ch) tag.style.background = ch.color;
      }
      body.textContent = text(say.text);
    }
    box.append(body);
    const hint = h('span', 'pq-hint', box);
    hint.textContent = b?.type === 'choice' ? '' : ended ? (o.mode === 'game' ? '↩ Voltar ao menu' : '') : '▾';
  }

  function drawChoices(b: Block | null) {
    choices.replaceChildren();
    choices.hidden = b?.type !== 'choice';
    if (b?.type !== 'choice') return;
    b.options.forEach((opt: Opt, i) => {
      const btn = h('button', 'pq-btn pq-choice', choices);
      btn.type = 'button';
      const n = h('span', 'pq-num', btn);
      n.textContent = String(i + 1);
      h('span', '', btn).textContent = text(opt.text) || '…';
      btn.addEventListener('click', (e) => { e.stopPropagation(); choose(opt.index); });
    });
  }

  function fx(kind: string, duration: number) {
    if (kind === 'shake') {
      stage.classList.remove('pq-shake');
      void stage.offsetWidth; // reinicia a animação
      stage.style.setProperty('--fxd', `${duration || 0.5}s`);
      stage.classList.add('pq-shake');
    } else if (kind === 'flash') {
      const f = h('div', 'pq-flash', stage);
      f.style.setProperty('--fxd', `${duration || 0.5}s`);
      f.addEventListener('animationend', () => f.remove());
    } else {
      black.style.setProperty('--fxd', `${duration}s`);
    }
  }

  // ---------- andamento ----------
  function show(r: StepResult) {
    const e = engine!;
    for (const ef of r.effects) {
      if (ef.k === 'sfx') void audio.sfx(ef.asset);
      if (ef.k === 'fx') fx(ef.effect, ef.duration);
    }
    const bgEffect = [...r.effects].reverse().find((x) => x.k === 'bg');
    const fade = r.effects.find((x) => x.k === 'audio');
    const fadeSecs = fade?.k === 'audio' ? fade.fade : 0;
    void audio.set('music', e.state.view.music, fadeSecs);
    void audio.set('ambient', e.state.view.ambient, fadeSecs);
    drawBg(e.state.view, bgEffect?.k === 'bg' ? bgEffect : undefined);
    drawSprites(e.state.view);
    black.classList.toggle('on', e.state.view.faded);

    block = r.block;
    if (block.type === 'say') lastSay = block;
    drawChoices(block);
    drawBox(block);
    o.onStep?.({ block, vars: structuredClone(e.state.vars), warnings: r.warnings });

    if (block.type === 'end' || block.type === 'error') saves?.clear();
    else saves?.save(e.state);

    if (block.type === 'curtain') {
      curtain.dataset.kind = block.kind;
      curtain.style.setProperty('--d', `${block.duration}s`);
      curtain.classList.remove('on');
      void curtain.offsetWidth;
      curtain.classList.add('on');
      timer = window.setTimeout(() => {
        curtain.classList.remove('on');
        if (!alive) return;
        e.advance();
        step();
      }, block.duration * 1000);
    }
  }
  function step() {
    show(engine!.run());
  }
  function advance() {
    if (!engine || !block) return;
    if (block.type === 'say') {
      engine.advance();
      step();
    } else if ((block.type === 'end' || block.type === 'error') && o.mode === 'game') {
      openMenu();
    }
  }
  function choose(index: number) {
    if (block?.type !== 'choice') return;
    const w = engine!.choose(index);
    if (w) o.onStep?.({ block, vars: structuredClone(engine!.state.vars), warnings: [w] });
    step();
  }

  function begin(state: GameState) {
    clearTimeout(timer);
    menu.hidden = true;
    stage.hidden = false;
    engine = new Engine(project, state);
    lastSay = null;
    shownBg = undefined;
    bgLayer.replaceChildren();
    sprites.replaceChildren();
    black.style.removeProperty('--fxd');
    step();
    stage.focus({ preventScroll: true });
  }

  // ---------- menu inicial (só no jogo) ----------
  function openMenu() {
    clearTimeout(timer);
    audio.silence();
    engine = null;
    block = null;
    stage.hidden = true;
    menu.hidden = false;
    menu.replaceChildren();
    const title = h('h1', 'pq-title', menu);
    title.textContent = project.name;
    const buttons = h('div', 'pq-menu-buttons', menu);
    const saved = saves?.load() ?? null;
    if (saved) {
      const c = h('button', 'pq-btn', buttons);
      c.type = 'button';
      c.textContent = 'Continuar';
      c.addEventListener('click', () => begin(saved));
    }
    const n = h('button', 'pq-btn', buttons);
    n.type = 'button';
    n.textContent = 'Nova partida';
    n.addEventListener('click', () => { saves?.clear(); begin(Engine.initialState(project)); });
    (buttons.firstElementChild as HTMLElement).focus({ preventScroll: true });
  }

  if (o.mode === 'game') {
    const m = h('button', 'pq-btn pq-small', top);
    m.type = 'button';
    m.textContent = 'Menu';
    m.addEventListener('click', (e) => { e.stopPropagation(); openMenu(); });
  }

  // ---------- controles: clique/toque e teclado ----------
  stage.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('button')) return;
    advance();
  });
  const onKey = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || stage.hidden) return;
    const t = e.target as HTMLElement;
    if (t.closest?.('input, textarea, select')) return;
    if (/^[1-9]$/.test(e.key) && block?.type === 'choice') {
      const opt = block.options[Number(e.key) - 1];
      if (opt) { e.preventDefault(); choose(opt.index); }
    } else if ((e.key === ' ' || e.key === 'Enter') && !t.closest?.('button')) {
      e.preventDefault();
      advance();
    }
  };
  window.addEventListener('keydown', onKey);

  if (o.mode === 'game') openMenu();
  else begin(Engine.initialState(project, o.from));

  return {
    destroy() {
      alive = false;
      clearTimeout(timer);
      audio.stop();
      window.removeEventListener('keydown', onKey);
      root.replaceChildren();
      root.classList.remove('pq');
    },
  };
}
