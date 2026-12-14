// Som do playtest: música e ambiente em laço (com entrada/saída gradual) e efeitos de uma vez.

import { loadMediaUrl } from '../media';

type Channel = 'music' | 'ambient';
const VOLUME: Record<Channel, number> = { music: 0.7, ambient: 0.5 };

function ramp(a: HTMLAudioElement, to: number, seconds: number, then?: () => void) {
  const from = a.volume;
  if (seconds <= 0) { a.volume = to; then?.(); return; }
  const t0 = performance.now();
  const timer = setInterval(() => {
    const k = Math.min(1, (performance.now() - t0) / (seconds * 1000));
    a.volume = Math.max(0, Math.min(1, from + (to - from) * k));
    if (k >= 1) { clearInterval(timer); then?.(); }
  }, 50);
}

export class PlaytestAudio {
  private cur: Partial<Record<Channel, { asset: string; el: HTMLAudioElement }>> = {};
  private closed = false;

  /** Põe o canal para tocar `asset` (ou parar, com null). Não reinicia se já é o mesmo áudio. */
  async set(channel: Channel, asset: string | null, fade: number) {
    const now = this.cur[channel];
    if (now?.asset === asset) return;
    if (now) {
      delete this.cur[channel];
      ramp(now.el, 0, fade, () => now.el.pause());
    }
    if (!asset) return;
    const url = await loadMediaUrl(asset);
    if (!url || this.closed || this.cur[channel]) return;
    const el = new Audio(url);
    el.loop = true;
    el.volume = fade > 0 ? 0 : VOLUME[channel];
    this.cur[channel] = { asset, el };
    void el.play().catch(() => undefined);
    if (fade > 0) ramp(el, VOLUME[channel], fade);
  }

  async sfx(asset: string) {
    const url = await loadMediaUrl(asset);
    if (url && !this.closed) void new Audio(url).play().catch(() => undefined);
  }

  stop() {
    this.closed = true;
    for (const c of Object.values(this.cur)) c?.el.pause();
    this.cur = {};
  }
}
