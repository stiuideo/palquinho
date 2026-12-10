import React, { useState } from 'react';
import type { Command, CommandType, Project, Scene } from '../shared/types';
import { parseScript } from '../shared/parse-script';
import { ADDABLE, CommandBody, TYPE_COLOR, TYPE_LABEL, newCommand, summary } from './commands';
import { StagePreview } from './StagePreview';
import { deleteScene } from './project-ops';

interface Props {
  p: Project;
  scene: Scene;
  sel: number | null;
  setSel: (i: number | null) => void;
  edit: (fn: (d: Project) => void, key?: string) => void;
  onPlaytest: () => void;
}

export function ScenePanel({ p, scene, sel, setSel, edit, onPlaytest }: Props) {
  const [addType, setAddType] = useState<CommandType>('say');
  const [script, setScript] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);

  const sceneOf = (d: Project) => d.scenes.find((s) => s.id === scene.id)!;
  const mutAt = (i: number, fn: (c: Command) => void, key?: string) =>
    edit((d) => fn(sceneOf(d).commands[i]), key ? `${scene.id}:${key}` : undefined);
  const insertAt = sel === null ? scene.commands.length : sel + 1;

  const addCommand = () => {
    const c = newCommand(addType, p);
    edit((d) => sceneOf(d).commands.splice(insertAt, 0, c));
    setSel(insertAt);
  };
  const remove = (i: number) => {
    edit((d) => sceneOf(d).commands.splice(i, 1));
    setSel(null);
  };
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= scene.commands.length) return;
    edit((d) => {
      const list = sceneOf(d).commands;
      [list[i], list[j]] = [list[j], list[i]];
    });
    setSel(j);
  };
  const addScript = () => {
    const r = parseScript(script, p);
    setWarnings(r.warnings);
    if (!r.commands.length) return;
    edit((d) => sceneOf(d).commands.splice(insertAt, 0, ...r.commands));
    setSel(insertAt + r.commands.length - 1);
    setScript('');
  };

  const onListKey = (e: React.KeyboardEvent) => {
    if (sel === null || !e.altKey) return;
    if (e.key === 'ArrowUp') { e.preventDefault(); move(sel, -1); }
    if (e.key === 'ArrowDown') { e.preventDefault(); move(sel, 1); }
  };

  return (
    <div className="panel-body">
      <div className="row">
        <input className="in grow title-in" aria-label="Nome da cena" value={scene.name}
          onChange={(e) => edit((d) => { sceneOf(d).name = e.target.value; }, 'sn' + scene.id)} />
        <button className="mini" disabled={p.start === scene.id} title="Definir como cena inicial" onClick={() => edit((d) => { d.start = scene.id; })}>
          {p.start === scene.id ? 'Início ✓' : 'Tornar início'}
        </button>
      </div>
      <div className="row">
        <button className="b sm" style={{ ['--bg' as string]: '#E5876A' }} onClick={onPlaytest}>Playtest daqui</button>
        <button className="b sm" style={{ ['--bg' as string]: '#FAF4E6' }} disabled={p.scenes.length < 2}
          onClick={() => { if (confirm(`Excluir a cena “${scene.name}”?`)) edit((d) => deleteScene(d, scene.id)); }}>
          Excluir cena
        </button>
      </div>

      <StagePreview p={p} scene={scene} idx={sel ?? scene.commands.length - 1} edit={edit} />

      <div className="cmd-list" onKeyDown={onListKey} data-testid="cmd-list">
        {scene.commands.length === 0 && <div className="hint">Cena vazia. Adicione comandos abaixo ou use o modo roteiro.</div>}
        {scene.commands.map((c, i) => {
          const open = sel === i;
          return (
            <div key={c.id} className={'cmd' + (open ? ' open' : '')} data-cmd={c.t}>
              <div className="cmd-head" tabIndex={0} onClick={() => setSel(open ? null : i)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel(open ? null : i); } }}>
                <span className="chip" style={{ ['--bg' as string]: TYPE_COLOR[c.t] }}>{TYPE_LABEL[c.t]}</span>
                {!open && <span className="sum">{summary(c, p)}</span>}
                {open && (
                  <span className="ctl" onClick={(e) => e.stopPropagation()}>
                    <button className="mini" title="Subir (Alt+↑)" onClick={() => move(i, -1)} disabled={i === 0}>↑</button>
                    <button className="mini" title="Descer (Alt+↓)" onClick={() => move(i, 1)} disabled={i === scene.commands.length - 1}>↓</button>
                    <button className="mini" title="Excluir comando" onClick={() => remove(i)}>✕</button>
                  </span>
                )}
              </div>
              {open && <div className="cmd-body"><CommandBody c={c} p={p} mut={(fn, key) => mutAt(i, fn, key)} /></div>}
            </div>
          );
        })}
      </div>

      <div className="row add-row">
        <select className="in grow" aria-label="Tipo de comando" value={addType} onChange={(e) => setAddType(e.target.value as CommandType)}>
          {ADDABLE.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
        </select>
        <button className="b sm" style={{ ['--bg' as string]: '#EBC25B' }} onClick={addCommand}>Adicionar</button>
      </div>

      <details className="script" open>
        <summary>Modo roteiro</summary>
        <textarea className="in area mono" rows={5} aria-label="Modo roteiro" value={script}
          placeholder={'Ana: Você chegou!\nAna (sorrindo): Achei que ia perder.\n[fundo Portão]\n? Ajudar -> Cena 2'}
          onChange={(e) => setScript(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); addScript(); } }} />
        <div className="row">
          <button className="b sm" style={{ ['--bg' as string]: '#8DB596' }} onClick={addScript}>Adicionar comandos (Ctrl+Enter)</button>
        </div>
        {warnings.map((w, i) => <div className="warn" key={i}>⚠ {w}</div>)}
        <div className="hint">Linha sem “Nome:” vira narração. Comandos: [fundo X] [música X] [parar música] [som X] [ambiente X] [mostrar Ana, expressão] [esconder Ana] [tremer] [flash] [escurecer] [clarear] [transição] [ir Cena] [fim]. Escolhas: “? texto -&gt; Cena”.</div>
      </details>
    </div>
  );
}
