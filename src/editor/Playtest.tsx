import React, { useEffect, useRef, useState } from 'react';
import type { Project, Value } from '../shared/types';
import { Engine } from '../shared/engine';
import { startGame } from '../player/player';
import { assetUrl } from './StagePreview';
import { Field, Sel, ValueInput } from './ui';

/** Roda o jogo dentro do editor, a partir de qualquer cena, com o estado das variáveis editável. */
export function Playtest({ p, startScene, onClose }: { p: Project; startScene: string; onClose: () => void }) {
  const [scene, setScene] = useState(startScene);
  const [vars, setVars] = useState<Record<string, Value>>(() => Engine.initialVars(p));
  const [portrait, setPortrait] = useState(false);
  const [run, setRun] = useState(0);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!root.current) return;
    const h = startGame(root.current, {
      game: p,
      resolve: (id) => assetUrl(p, id) || undefined,
      startState: Engine.initialState(p, scene, vars),
      autosaveKey: null,
    });
    return () => h.destroy();
    // O jogo só reinicia pelo botão "Reiniciar" ou ao trocar a orientação.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, portrait]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="playtest" role="dialog" aria-label="Playtest">
      <aside className="pt-side">
        <h2>Playtest</h2>
        <Field label="Começar na cena">
          <Sel value={scene} onChange={setScene} options={p.scenes.map((s) => ({ value: s.id, label: s.name }))} />
        </Field>
        <div className="lab">Estado inicial das variáveis</div>
        {p.variables.length === 0 && <div className="hint">Sem variáveis.</div>}
        {p.variables.map((v) => (
          <Field key={v.name} label={`${v.name} (${v.type === 'list' ? 'lista' : v.type === 'boolean' ? 'v/f' : v.type})`}>
            <ValueInput type={v.type} value={vars[v.name]} onChange={(val) => setVars({ ...vars, [v.name]: val })} />
          </Field>
        ))}
        <button className="b sm" style={{ ['--bg' as string]: '#E5876A' }} onClick={() => setRun(run + 1)}>Reiniciar</button>
        <button className="b sm" style={{ ['--bg' as string]: '#7FA8C9' }} onClick={() => setPortrait(!portrait)}>
          Tela: {portrait ? 'retrato' : 'paisagem'}
        </button>
        <button className="b sm" style={{ ['--bg' as string]: '#FAF4E6' }} onClick={onClose}>Fechar (Esc)</button>
        <div className="hint">Clique ou Espaço/Enter avançam o texto. O autosave não é usado no playtest.</div>
      </aside>
      <div className="pt-stage">
        <div className={'pt-frame' + (portrait ? ' portrait' : '')}>
          <div ref={root} className="pt-root" data-testid="playtest-root" />
        </div>
      </div>
    </div>
  );
}
