import { useEffect, useRef, useState } from 'react';
import type { Vars } from '../../shared/engine';
import { createPlayer } from '../../player/player';
import '../../player/player.css';
import { loadMediaUrl } from '../media';
import { editor, useEditor } from '../store';

const valueText = (val: Vars[string] | undefined) =>
  typeof val === 'boolean' ? (val ? 'verdadeiro' : 'falso') : Array.isArray(val) ? `[${val.join(', ')}]` : String(val ?? '');

/** Jogo de teste dentro do editor: a mesma tela e o mesmo motor do jogo exportado, com controles de teste em volta. */
export function Playtest() {
  const play = useEditor((s) => s.play)!;
  const project = useEditor((s) => s.project)!;
  const host = useRef<HTMLDivElement>(null);
  const [vars, setVars] = useState<Vars>({});
  const [warnings, setWarnings] = useState<string[]>([]);
  const [ended, setEnded] = useState<string | null>(null);
  const [showVars, setShowVars] = useState(false);
  const [portrait, setPortrait] = useState(false);
  const [round, setRound] = useState(0);
  const [asGame, setAsGame] = useState(false);

  useEffect(() => {
    setWarnings([]);
    setEnded(null);
    // O jogo usa uma cópia do projeto do momento em que começou.
    const p = createPlayer(host.current!, {
      project, mode: asGame ? 'game' : 'playtest', from: play.from, resolve: loadMediaUrl, storage: localStorage,
      onStep: ({ block, vars: v, warnings: w }) => {
        setVars(v);
        if (w.length) setWarnings((old) => [...new Set([...old, ...w])]);
        setEnded(block.type === 'end' ? 'Fim' : block.type === 'error' ? block.message : null);
      },
    });
    return () => p.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round, asGame]);

  const close = () => editor.setPlay(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  return (
    <div className="play" role="dialog" aria-label="Playtest" aria-modal="true">
      <div className="play-bar">
        <b>Playtest</b>
        <button className="mini" onClick={() => setRound((n) => n + 1)}>↺ Recomeçar</button>
        <button className="mini" aria-pressed={showVars} onClick={() => setShowVars(!showVars)}>Variáveis</button>
        <button className="mini" aria-pressed={asGame} title="Abre com o menu inicial e o salvamento automático, como no jogo exportado" onClick={() => setAsGame(!asGame)}>Como o jogador</button>
        <button className="mini" aria-pressed={portrait} title="Ver como no celular em pé" onClick={() => setPortrait(!portrait)}>Celular em pé</button>
        <span style={{ flex: 1 }} />
        <span className="hint" style={{ fontSize: 12, color: '#C9C2D0' }}>Espaço / clique avança · 1–9 escolhe · Esc fecha</span>
        <button className="mini" onClick={close}>✕ Fechar</button>
      </div>
      {warnings.length > 0 && (
        <div className="play-warn" role="status" aria-label="Avisos do playtest">
          <b>{warnings.length} {warnings.length === 1 ? 'pendência' : 'pendências'} no caminho:</b>
          <ul>{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
        </div>
      )}
      <div className="play-main">
        <div className={portrait ? 'play-screen play-portrait' : 'play-screen'}>
          <div ref={host} className="play-game" data-testid="play-stage" />
          {ended !== null && !asGame && (
            <div className="play-end" data-testid="play-end">
              <b>{ended === 'Fim' ? 'Fim do teste' : 'Algo deu errado'}</b>
              {ended !== 'Fim' && <p>{ended}</p>}
              <div className="row" style={{ gap: 8 }}>
                <button className="b" style={{ ['--bg' as string]: 'var(--mostarda)' }} onClick={() => setRound((n) => n + 1)}>Jogar de novo</button>
                <button className="b" style={{ ['--bg' as string]: 'var(--marfim)' }} onClick={close}>Voltar ao editor</button>
              </div>
            </div>
          )}
        </div>
        {showVars && (
          <aside className="play-vars" aria-label="Variáveis do jogo">
            <b>Variáveis</b>
            {project.variables.length === 0 && <span className="hint">Nenhuma variável.</span>}
            {project.variables.map((v) => (
              <div key={v.id} data-var={v.name}><span>{v.name}</span><code>{valueText(vars[v.id])}</code></div>
            ))}
          </aside>
        )}
      </div>
    </div>
  );
}
