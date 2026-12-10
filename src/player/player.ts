// Player: desenha o jogo no navegador. Usado no jogo exportado e no playtest do editor.

import { Engine, type Block, type Effect, type GameState, type StepResult, type View } from '../shared/engine';
import type { L10n, Project } from '../shared/types';

export interface PlayerOptions {
  game: Project & { buildId?: string };
  /** Converte o id de uma mídia em URL. */
  resolve(assetId: string): string | undefined;
  language?: string;
  /** Playtest: começa direto neste estado, sem tela de título nem autosave. */
  startState?: GameState;
  /** Chave do localStorage para o autosave. null = sem autosave. */
  autosaveKey?: string | null;
}
export interface PlayerHandle {
  destroy(): void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent?: HTMLElement) {
  const e = document.createElement(tag);
  e.className = cls;
  parent?.appendChild(e);
  return e;
}

/** Um canal de áudio com loop e fade (música ou ambiente). */
class Channel {
  private audio: HTMLAudioElement | null = null;
  private url: string | null = null;
  constructor(private volume: number) {}

  private fade(a: HTMLAudioElement, to: number, sec: number, done?: () => void) {
    const from = a.volume;
    const steps = Math.max(1, Math.round((sec * 1000) / 50));
    let i = 0;
    const t = setInterval(() => {
      i++;
      a.volume = Math.min(1, Math.max(0, from + ((to - from) * i) / steps));
      if (i >= steps) {
        clearInterval(t);
        done?.();
      }
    }, 50);
  }

  set(url: string | null, fadeSec: number) {
    if (url === this.url) return;
    const old = this.audio;
    this.url = url;
    this.audio = null;
    if (old) {
      if (fadeSec > 0) this.fade(old, 0, fadeSec, () => old.pause());
      else old.pause();
    }
    if (!url) return;
    const a = new Audio(url);
    a.loop = true;
    a.volume = fadeSec > 0 ? 0 : this.volume;
    a.play().catch(() => {});
    if (fadeSec > 0) this.fade(a, this.volume, fadeSec);
    this.audio = a;
  }

  stop() {
    this.audio?.pause();
    this.audio = null;
    this.url = null;
  }
}

/** Cor de texto (tinta ou papel) com melhor contraste sobre a cor do personagem. */
function inkOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return '#34303a';
  const n = parseInt(m[1], 16);
  const lin = (c: number) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return L > 0.3 ? '#34303a' : '#fbf3e2';
}

export function startGame(root: HTMLElement, opts: PlayerOptions): PlayerHandle {
  const { game } = opts;
  const lang = opts.language ?? game.defaultLanguage;
  const pick = (t: L10n) => t[lang] ?? t[game.defaultLanguage] ?? Object.values(t)[0] ?? '';
  const charById = (id: string) => game.characters.find((c) => c.id === id);
  const url = (id?: string | null) => (id ? opts.resolve(id) : undefined);
  const key = opts.autosaveKey === undefined ? `palquinho:${game.name}` : opts.autosaveKey;

  root.innerHTML = '';
  root.classList.add('pq-root');
  const stage = el('div', 'pq-stage', root);
  const bg = el('div', 'pq-bg', stage);
  const spritesEl = el('div', 'pq-sprites', stage);
  const fxFade = el('div', 'pq-fade', stage);
  const fxFlash = el('div', 'pq-flash', stage);
  const box = el('div', 'pq-box', root);
  const portrait = el('img', 'pq-portrait', box);
  const boxBody = el('div', 'pq-body', box);
  const nameEl = el('div', 'pq-name', boxBody);
  const textEl = el('div', 'pq-text', boxBody);
  const nextEl = el('div', 'pq-next', box);
  nextEl.textContent = '▾';
  const choicesEl = el('div', 'pq-choices', root);
  const curtain = el('div', 'pq-curtain', root);
  const overlay = el('div', 'pq-overlay', root);
  box.hidden = true;
  choicesEl.hidden = true;
  curtain.hidden = true;

  const music = new Channel(0.8);
  const ambient = new Channel(0.6);
  let engine: Engine | null = null;
  let current: Block | null = null;
  let typing: number | null = null;
  let fullText = '';
  let busy = false;
  let destroyed = false;
  let pendingBg: { transition: string; duration: number } | null = null;
  const pendingFade: Record<string, number> = { music: 0, ambient: 0 };
  let shownBg: string | null = null;
  const spriteEls = new Map<string, HTMLElement>();

  // ---------- autosave ----------
  const readSave = (): GameState | null => {
    if (!key) return null;
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const s = JSON.parse(raw) as { buildId?: string; state?: GameState };
      // Jogo novo (conteúdo mudou): o autosave antigo é descartado.
      if (s.buildId !== game.buildId || !s.state) {
        localStorage.removeItem(key);
        return null;
      }
      return s.state;
    } catch {
      return null;
    }
  };
  const writeSave = () => {
    if (!key || !engine) return;
    try {
      localStorage.setItem(key, JSON.stringify({ buildId: game.buildId, state: engine.state }));
    } catch {
      /* armazenamento cheio ou bloqueado: segue sem salvar */
    }
  };
  const clearSave = () => {
    if (key) {
      try {
        localStorage.removeItem(key);
      } catch {
        /* ignora */
      }
    }
  };

  // ---------- desenho ----------
  const setBgInstant = (asset: string | null) => {
    shownBg = asset;
    const u = url(asset);
    bg.style.backgroundImage = u ? `url("${u}")` : 'none';
  };

  function drawBg(asset: string | null) {
    if (asset === shownBg) return;
    const tr = pendingBg;
    pendingBg = null;
    const u = url(asset);
    if (!tr || tr.transition === 'cut' || !u) return setBgInstant(asset);
    shownBg = asset;
    const layer = el('div', 'pq-bg', stage);
    stage.insertBefore(layer, spritesEl);
    layer.style.backgroundImage = `url("${u}")`;
    const from =
      tr.transition === 'dissolve'
        ? { opacity: 0 }
        : { transform: `translateX(${tr.transition === 'slide-left' ? 100 : -100}%)` };
    const to = tr.transition === 'dissolve' ? { opacity: 1 } : { transform: 'translateX(0)' };
    layer.animate([from, to], { duration: tr.duration * 1000, easing: 'ease-in-out' }).finished.then(
      () => {
        bg.style.backgroundImage = `url("${u}")`;
        layer.remove();
      },
      () => layer.remove(),
    );
  }

  function drawSprites(view: View) {
    const alive = new Set<string>();
    for (const s of view.sprites) {
      alive.add(s.char);
      const ch = charById(s.char);
      const assetId = ch?.sprites.find((x) => x.expression === s.expression)?.asset ?? ch?.sprites[0]?.asset;
      const u = url(assetId);
      let node = spriteEls.get(s.char);
      const wantImg = !!u;
      if (node && (node.tagName === 'IMG') !== wantImg) {
        node.remove();
        node = undefined;
      }
      if (!node) {
        node = wantImg ? el('img', 'pq-sprite', spritesEl) : el('div', 'pq-sprite pq-ph', spritesEl);
        spriteEls.set(s.char, node);
      }
      if (node instanceof HTMLImageElement) {
        if (node.getAttribute('src') !== u) node.src = u!;
      } else {
        node.textContent = ch?.name ?? '?';
        node.style.background = ch?.color ?? '#999';
      }
      node.style.left = `${s.x}%`;
      node.style.bottom = `${s.y}%`;
      node.style.height = `${80 * s.scale}%`;
    }
    for (const [id, node] of spriteEls) {
      if (!alive.has(id)) {
        node.remove();
        spriteEls.delete(id);
      }
    }
  }

  function applyView(view: View, instant = false) {
    drawBg(view.bg);
    drawSprites(view);
    music.set(url(view.music) ?? null, instant ? 0 : pendingFade.music);
    ambient.set(url(view.ambient) ?? null, instant ? 0 : pendingFade.ambient);
    pendingFade.music = pendingFade.ambient = 0;
    if (instant) fxFade.style.transition = 'none';
    fxFade.style.opacity = view.faded ? '1' : '0';
    if (instant) void fxFade.offsetWidth;
  }

  function applyEffects(effects: Effect[]) {
    for (const e of effects) {
      if (e.k === 'bg') pendingBg = { transition: e.transition, duration: e.duration };
      else if (e.k === 'audio') pendingFade[e.channel] = e.fade;
      else if (e.k === 'sfx') {
        const u = url(e.asset);
        if (u) new Audio(u).play().catch(() => {});
      } else if (e.k === 'fx') {
        if (e.effect === 'shake') {
          stage.animate(
            [0, -12, 10, -8, 6, -3, 0].map((x) => ({ transform: `translate(${x}px, ${x / 2}px)` })),
            { duration: e.duration * 1000 },
          );
        } else if (e.effect === 'flash') {
          fxFlash.animate([{ opacity: 0.9 }, { opacity: 0 }], { duration: e.duration * 1000 });
        } else {
          fxFade.style.transition = `opacity ${e.duration}s linear`;
        }
      }
    }
  }

  async function playCurtain(kind: string, ms: number) {
    const half = Math.max(50, ms / 2);
    curtain.hidden = false;
    const hidden = kind === 'fade' ? { opacity: 0 } : { transform: `translateX(${kind === 'wipe-left' ? 100 : -100}%)` };
    const shown = kind === 'fade' ? { opacity: 1 } : { transform: 'translateX(0)' };
    const out = kind === 'fade' ? { opacity: 0 } : { transform: `translateX(${kind === 'wipe-left' ? -100 : 100}%)` };
    const cover = curtain.animate([hidden, shown], { duration: half, fill: 'forwards' });
    await cover.finished;
    return async () => {
      const reveal = curtain.animate([shown, out], { duration: half, fill: 'forwards' });
      await reveal.finished;
      cover.cancel();
      reveal.cancel();
      curtain.hidden = true;
    };
  }

  // ---------- fluxo ----------
  function stopTyping() {
    if (typing !== null) clearInterval(typing);
    typing = null;
  }

  function showSay(b: Extract<Block, { type: 'say' }>) {
    const ch = b.who ? charById(b.who) : undefined;
    box.hidden = false;
    nameEl.textContent = ch?.name ?? '';
    if (ch?.color) {
      nameEl.style.setProperty('--pq-name-bg', ch.color);
      nameEl.style.setProperty('--pq-name-fg', inkOn(ch.color));
    } else {
      nameEl.style.removeProperty('--pq-name-bg');
      nameEl.style.removeProperty('--pq-name-fg');
    }
    nameEl.hidden = !ch;
    const pu = url(ch?.portrait);
    portrait.hidden = !pu;
    if (pu) portrait.src = pu;
    fullText = pick(b.text);
    textEl.textContent = '';
    nextEl.style.visibility = 'hidden';
    box.classList.toggle('pq-narr', !ch);
    let i = 0;
    stopTyping();
    typing = window.setInterval(() => {
      i++;
      textEl.textContent = fullText.slice(0, i);
      if (i >= fullText.length) finishTyping();
    }, 26);
  }
  function finishTyping() {
    stopTyping();
    textEl.textContent = fullText;
    nextEl.style.visibility = 'visible';
  }

  function showChoices(b: Extract<Block, { type: 'choice' }>) {
    choicesEl.innerHTML = '';
    choicesEl.hidden = false;
    b.options.forEach((o, n) => {
      const btn = el('button', 'pq-choice', choicesEl);
      el('span', 'pq-num', btn).textContent = String(n + 1);
      el('span', 'pq-label', btn).textContent = pick(o.text);
      btn.onclick = (ev) => {
        ev.stopPropagation();
        choicesEl.hidden = true;
        engine!.choose(o.index);
        void step(engine!.run());
      };
    });
  }

  function showEnd() {
    clearSave();
    box.hidden = true;
    overlay.hidden = false;
    overlay.innerHTML = '';
    const t = el('div', 'pq-title-text', overlay);
    t.textContent = 'Fim';
    const b = el('button', 'pq-btn', overlay);
    b.textContent = opts.startState ? 'Reiniciar' : 'Voltar ao início';
    b.onclick = (ev) => {
      ev.stopPropagation();
      showTitle();
    };
  }

  async function show(block: Block): Promise<void> {
    current = block;
    if (block.type === 'say') {
      showSay(block);
      writeSave();
    } else if (block.type === 'choice') {
      box.hidden = true;
      showChoices(block);
      writeSave();
    } else if (block.type === 'curtain') {
      busy = true;
      const reveal = await playCurtain(block.kind, block.duration * 1000);
      if (destroyed) return;
      engine!.advance();
      const r = engine!.run();
      applyEffects(r.effects);
      applyView(engine!.state.view);
      await reveal();
      busy = false;
      if (!destroyed) await show(r.block);
    } else {
      showEnd();
    }
  }

  async function step(res: StepResult) {
    if (destroyed) return;
    applyEffects(res.effects);
    applyView(engine!.state.view);
    await show(res.block);
  }

  function begin(state?: GameState) {
    overlay.hidden = true;
    stopTyping();
    spriteEls.forEach((n) => n.remove());
    spriteEls.clear();
    engine = new Engine(game, state ?? Engine.initialState(game));
    setBgInstant(engine.state.view.bg);
    applyView(engine.state.view, true);
    void step(engine.run());
  }

  function showTitle() {
    stopTyping();
    music.stop();
    ambient.stop();
    box.hidden = true;
    choicesEl.hidden = true;
    current = null;
    if (opts.startState) return begin(opts.startState);
    overlay.hidden = false;
    overlay.innerHTML = '';
    const t = el('div', 'pq-title-text', overlay);
    t.textContent = game.name;
    const saved = readSave();
    if (saved) {
      const c = el('button', 'pq-btn', overlay);
      c.textContent = 'Continuar';
      c.onclick = (ev) => {
        ev.stopPropagation();
        begin(saved);
      };
    }
    const n = el('button', 'pq-btn', overlay);
    n.textContent = 'Nova partida';
    n.onclick = (ev) => {
      ev.stopPropagation();
      clearSave();
      begin();
    };
  }

  // ---------- entrada: clique/toque e teclado ----------
  function advanceInput() {
    if (busy || !engine || !current || current.type !== 'say') return;
    if (typing !== null) return finishTyping();
    engine.advance();
    void step(engine.run());
  }
  const onKey = (e: KeyboardEvent) => {
    if (!root.isConnected) return;
    const tg = e.target as HTMLElement | null;
    if (tg && /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(tg.tagName)) return;
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      advanceInput();
    }
  };
  root.addEventListener('click', advanceInput);
  window.addEventListener('keydown', onKey);
  // Retrato x paisagem pelo tamanho do próprio palco (funciona também dentro do playtest).
  const ro = new ResizeObserver(() => root.classList.toggle('pq-portrait', root.clientHeight > root.clientWidth));
  ro.observe(root);

  showTitle();

  return {
    destroy() {
      destroyed = true;
      stopTyping();
      music.stop();
      ambient.stop();
      window.removeEventListener('keydown', onKey);
      root.removeEventListener('click', advanceInput);
      ro.disconnect();
      root.innerHTML = '';
      root.classList.remove('pq-root', 'pq-portrait');
    },
  };
}
