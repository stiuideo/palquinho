import { useCallback, useEffect, useRef, useState } from 'react';
import { Engine, type Block, type View } from '../../shared/engine';
import type { Project } from '../../shared/types';
import { useMediaUrl } from '../media';
import { editor, useEditor } from '../store';
import { PlaytestAudio } from './audio';

interface Shot { block: Block; view: View; vars: Engine['state']['vars'] }

const textOf = (p: Project, t: Record<string, string>) => t[p.defaultLanguage] ?? Object.values(t)[0] ?? '';

function Sprite({ p, char, expression, x, y, scale }: { p: Project; char: string; expression: string; x: number; y: number; scale: number }) {
  const ch = p.characters.find((c) => c.id === char);
  const url = useMediaUrl(ch?.sprites.find((s) => s.expression === expression)?.asset ?? null);
  if (!ch) return null;
  return (
    <div className="play-sprite" data-char={ch.name} style={{ left: `${x}%`, bottom: `${y}%`, height: `${78 * scale}%` }}>
      {url ? <img src={url} alt={ch.name} draggable={false} /> : <div className="stage-ghost" style={{ borderColor: ch.color, color: ch.color }}>{ch.name}</div>}
    </div>
  );
}

function Portrait({ p, who }: { p: Project; who: string }) {
  const url = useMediaUrl(p.characters.find((c) => c.id === who)?.portrait ?? null);
  return url ? <img className="play-portrait" src={url} alt="" draggable={false} /> : null;
}

/** Jogo de teste dentro do editor: usa o mesmo motor do jogo exportado. */
export function Playtest() {
  const play = useEditor((s) => s.play)!;
  const project = useEditor((s) => s.project)!;
  const engine = useRef<Engine | null>(null);
  const audio = useRef<PlaytestAudio | null>(null);
  const [shot, setShot] = useState<Shot | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [showVars, setShowVars] = useState(false);
  const [fx, setFx] = useState<{ kind: string; n: number } | null>(null);
  const [bgKey, setBgKey] = useState({ n: 0, transition: 'cut', duration: 0 });
  const [curtain, setCurtain] = useState<{ kind: string; duration: number } | null>(null);
  const [round, setRound] = useState(0);

  const step = useCallback(() => {
    const e = engine.current!;
    const r = e.run();
    for (const ef of r.effects) {
      if (ef.k === 'sfx') void audio.current!.sfx(ef.asset);
      if (ef.k === 'fx') setFx((o) => ({ kind: ef.effect + ':' + ef.duration, n: (o?.n ?? 0) + 1 }));
      if (ef.k === 'bg') setBgKey((o) => ({ n: o.n + 1, transition: ef.transition, duration: ef.duration }));
    }
    const fade = r.effects.find((x) => x.k === 'audio');
    void audio.current!.set('music', e.state.view.music, fade && fade.k === 'audio' ? fade.fade : 0);
    void audio.current!.set('ambient', e.state.view.ambient, fade && fade.k === 'audio' ? fade.fade : 0);
    if (r.warnings.length) setWarnings((w) => [...new Set([...w, ...r.warnings])]);
    setShot({ block: r.block, view: structuredClone(e.state.view), vars: structuredClone(e.state.vars) });
    if (r.block.type === 'curtain') {
      setCurtain({ kind: r.block.kind, duration: r.block.duration });
      setTimeout(() => { setCurtain(null); e.advance(); step(); }, r.block.duration * 1000);
    }
  }, []);

  useEffect(() => {
    engine.current = new Engine(project, Engine.initialState(project, play.from));
    audio.current = new PlaytestAudio();
    setWarnings([]);
    setFx(null);
    setCurtain(null);
    step();
    return () => audio.current?.stop();
    // O jogo usa uma cópia do projeto do momento em que começou.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round]);

  const advance = () => {
    if (!engine.current || shot?.block.type !== 'say') return;
    engine.current.advance();
    step();
  };
  const choose = (i: number) => {
    const w = engine.current!.choose(i);
    if (w) setWarnings((o) => [...new Set([...o, w])]);
    step();
  };
  const close = () => editor.setPlay(null);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if ((e.key === ' ' || e.key === 'Enter') && (e.target as HTMLElement).tagName !== 'BUTTON') { e.preventDefault(); advance(); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  const bgUrl = useMediaUrl(shot?.view.bg ?? null);
  const b = shot?.block;
  const speaker = b?.type === 'say' && b.who ? project.characters.find((c) => c.id === b.who) : null;
  const [fxName, fxDur] = fx ? fx.kind.split(':') : [];

  return (
    <div className="play" role="dialog" aria-label="Playtest" aria-modal="true">
      <div className="play-bar">
        <b>Playtest</b>
        <button className="mini" onClick={() => setRound((n) => n + 1)}>↺ Recomeçar</button>
        <button className="mini" aria-pressed={showVars} onClick={() => setShowVars(!showVars)}>Variáveis</button>
        <span style={{ flex: 1 }} />
        <span className="hint" style={{ fontSize: 12 }}>Espaço / clique avança · Esc fecha</span>
        <button className="mini" onClick={close}>✕ Fechar</button>
      </div>
      {warnings.length > 0 && (
        <div className="play-warn" role="status" aria-label="Avisos do playtest">
          <b>{warnings.length} {warnings.length === 1 ? 'pendência' : 'pendências'} no caminho:</b>
          <ul>{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
        </div>
      )}
      <div className="play-main">
        <div className="play-stage" data-testid="play-stage" onClick={advance}
          data-fx={fxName} data-fxn={fx?.n} style={{ ['--fxd' as string]: `${fxDur ?? 0.5}s` }}>
          <div key={bgKey.n} className="play-bg" data-tr={bgKey.transition} style={{ ['--bgd' as string]: `${bgKey.duration}s`, ...(bgUrl ? { backgroundImage: `url(${bgUrl})` } : {}) }} />
          {shot?.view.sprites.map((s) => <Sprite key={s.char} p={project} {...s} />)}
          {b?.type === 'say' && (
            <div className="play-box" data-testid="play-line">
              {b.who && <Portrait p={project} who={b.who} />}
              <div>
                {speaker && <b className="play-name" style={{ color: speaker.color }}>{speaker.name}</b>}
                {b.who === '' && <b className="play-name" style={{ opacity: 0.7 }}>(sem personagem)</b>}
                <div className="play-text">{textOf(project, b.text)}</div>
              </div>
            </div>
          )}
          {b?.type === 'choice' && (
            <div className="play-choices">
              {b.options.map((o) => (
                <button key={o.index} className="play-choice" onClick={(e) => { e.stopPropagation(); choose(o.index); }}>{textOf(project, o.text) || '…'}</button>
              ))}
            </div>
          )}
          {shot?.view.faded && <div className="play-black" />}
          {fxName === 'flash' && <div key={fx!.n} className="play-flash" />}
          {curtain && <div className="play-curtain" data-kind={curtain.kind} style={{ ['--cd' as string]: `${curtain.duration}s` }} />}
          {(b?.type === 'end' || b?.type === 'error') && (
            <div className="play-end" data-testid="play-end">
              <b>{b.type === 'end' ? 'Fim' : 'Algo deu errado'}</b>
              {b.type === 'error' && <p>{b.message}</p>}
              <div className="row" style={{ gap: 8 }}>
                <button className="b" style={{ ['--bg' as string]: 'var(--mostarda)' }} onClick={(e) => { e.stopPropagation(); setRound((n) => n + 1); }}>Jogar de novo</button>
                <button className="b" style={{ ['--bg' as string]: 'var(--marfim)' }} onClick={(e) => { e.stopPropagation(); close(); }}>Voltar ao editor</button>
              </div>
            </div>
          )}
        </div>
        {showVars && (
          <aside className="play-vars" aria-label="Variáveis do jogo">
            <b>Variáveis</b>
            {project.variables.length === 0 && <span className="hint">Nenhuma variável.</span>}
            {project.variables.map((v) => {
              const val = shot?.vars[v.id];
              return (
                <div key={v.id} data-var={v.name}>
                  <span>{v.name}</span>
                  <code>{typeof val === 'boolean' ? (val ? 'verdadeiro' : 'falso') : Array.isArray(val) ? `[${val.join(', ')}]` : String(val ?? '')}</code>
                </div>
              );
            })}
          </aside>
        )}
      </div>
    </div>
  );
}
