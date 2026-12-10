import React from 'react';
import type { Command, CommandType, Project } from '../shared/types';
import { uid } from '../shared/util';
import { AssignEditor, CondEditor, Field, Num, Sel, defaultFor, type Opt } from './ui';

export const TYPE_LABEL: Record<CommandType, string> = {
  say: 'FALA', bg: 'FUNDO', show: 'MOSTRAR', hide: 'ESCONDER', expr: 'EXPRESSÃO', music: 'MÚSICA', ambient: 'AMBIENTE',
  sfx: 'SOM', choice: 'ESCOLHA', set: 'VARIÁVEL', if: 'SE', goto: 'IR PARA', fx: 'EFEITO', curtain: 'TRANSIÇÃO', end: 'FIM',
};
export const TYPE_COLOR: Record<CommandType, string> = {
  say: '#E59AA4', bg: '#7FA8C9', show: '#8DB596', hide: '#8DB596', expr: '#8DB596', music: '#A99BC9', ambient: '#A99BC9',
  sfx: '#A99BC9', choice: '#EBC25B', set: '#E5876A', if: '#EBC25B', goto: '#EBC25B', fx: '#D8CDB4', curtain: '#D8CDB4', end: '#CFC6B3',
};
export const ADDABLE: CommandType[] = [
  'say', 'bg', 'show', 'hide', 'expr', 'music', 'ambient', 'sfx', 'choice', 'set', 'if', 'goto', 'fx', 'curtain', 'end',
];

const firstOf = <T,>(a: T[]): T | undefined => a[0];

export function newCommand(t: CommandType, p: Project): Command {
  const id = uid('c_');
  const lang = p.defaultLanguage;
  const ch = firstOf(p.characters);
  const img = p.assets.find((a) => a.kind === 'image');
  const aud = p.assets.find((a) => a.kind === 'audio');
  const v = firstOf(p.variables);
  switch (t) {
    case 'say': return { id, t, who: null, text: { [lang]: '' } };
    case 'bg': return { id, t, asset: img?.id ?? null, transition: 'cut', duration: 0.6 };
    case 'show': return { id, t, char: ch?.id ?? '', expression: ch?.sprites[0]?.expression ?? 'normal', x: 50, y: 0, scale: 1 };
    case 'hide': return { id, t, char: ch?.id ?? '' };
    case 'expr': return { id, t, char: ch?.id ?? '', expression: ch?.sprites[0]?.expression ?? 'normal' };
    case 'music': case 'ambient': return { id, t, action: 'play', asset: aud?.id, fade: 1 };
    case 'sfx': return { id, t, asset: aud?.id ?? '' };
    case 'choice': return { id, t, options: [{ text: { [lang]: '' }, goto: '' }] };
    case 'set': return { id, t, assign: { var: v?.name ?? '', op: '=', value: defaultFor(v?.type ?? 'number') } };
    case 'if': return { id, t, cond: { all: [] }, then: '' };
    case 'goto': return { id, t, scene: '' };
    case 'fx': return { id, t, effect: 'shake', duration: 0.5 };
    case 'curtain': return { id, t, kind: 'fade', duration: 1.2 };
    case 'end': return { id, t };
  }
}

/** Resumo de uma linha, mostrado nos comandos que não estão selecionados. */
export function summary(c: Command, p: Project): string {
  const lang = p.defaultLanguage;
  const nameOf = (id: string) => p.characters.find((x) => x.id === id)?.name ?? '?';
  const asset = (id?: string | null) => p.assets.find((a) => a.id === id)?.name ?? '—';
  const scene = (id?: string) => p.scenes.find((s) => s.id === id)?.name ?? '(sem destino)';
  switch (c.t) {
    case 'say': return `${c.who ? nameOf(c.who) : 'Narrador'}: ${c.text[lang] ?? ''}`;
    case 'bg': return asset(c.asset);
    case 'show': return `${nameOf(c.char)}, ${c.expression}`;
    case 'hide': return nameOf(c.char);
    case 'expr': return `${nameOf(c.char)} → ${c.expression}`;
    case 'music': case 'ambient': return c.action === 'stop' ? 'parar' : asset(c.asset);
    case 'sfx': return asset(c.asset);
    case 'choice': return c.options.map((o) => o.text[lang] || '…').join(' / ');
    case 'set': return `${c.assign.var} ${c.assign.op} ${c.assign.op === 'toggle' ? '' : JSON.stringify(c.assign.value)}`;
    case 'if': return `→ ${scene(c.then)}${c.else ? `, senão ${scene(c.else)}` : ''}`;
    case 'goto': return scene(c.scene);
    case 'fx': return c.effect;
    case 'curtain': return c.kind;
    case 'end': return 'a história termina aqui';
  }
}

interface BodyProps {
  c: Command;
  p: Project;
  /** Altera o comando; `key` agrupa digitação seguida em um passo de desfazer. */
  mut: (fn: (c: Command) => void, key?: string) => void;
}

export function CommandBody({ c, p, mut }: BodyProps) {
  const lang = p.defaultLanguage;
  const chars: Opt[] = p.characters.map((x) => ({ value: x.id, label: x.name }));
  const scenes: Opt[] = p.scenes.map((s) => ({ value: s.id, label: s.name }));
  const images: Opt[] = p.assets.filter((a) => a.kind === 'image').map((a) => ({ value: a.id, label: a.name }));
  const audios: Opt[] = p.assets.filter((a) => a.kind === 'audio').map((a) => ({ value: a.id, label: a.name }));
  const exprOpts = (char: string): Opt[] =>
    (p.characters.find((x) => x.id === char)?.sprites ?? []).map((s) => ({ value: s.expression, label: s.expression }));
  const set = <K extends string>(patch: Partial<Record<K, unknown>>, key?: string) =>
    mut((cmd) => Object.assign(cmd, patch), key ? key + c.id : undefined);

  switch (c.t) {
    case 'say':
      return (
        <div className="stack">
          <Field label="Quem fala">
            <Sel value={c.who ?? ''} onChange={(v) => set({ who: v || null })} options={chars} placeholder="Narrador" />
          </Field>
          <textarea className="in area" rows={3} placeholder="Texto da fala" value={c.text[lang] ?? ''}
            onChange={(e) => mut((cmd) => { if (cmd.t === 'say') cmd.text[lang] = e.target.value; }, 'txt' + c.id)} />
        </div>
      );
    case 'bg':
      return (
        <div className="row wrap">
          <Field label="Imagem" grow><Sel value={c.asset ?? ''} onChange={(v) => set({ asset: v || null })} options={images} placeholder="— nenhuma —" /></Field>
          <Field label="Entrada">
            <Sel value={c.transition} onChange={(v) => set({ transition: v })}
              options={[{ value: 'cut', label: 'corte seco' }, { value: 'dissolve', label: 'dissolver' }, { value: 'slide-left', label: 'deslizar ←' }, { value: 'slide-right', label: 'deslizar →' }]} />
          </Field>
          <Field label="Duração (s)"><Num value={c.duration} step={0.1} min={0} onChange={(v) => set({ duration: v }, 'dur')} /></Field>
        </div>
      );
    case 'show':
      return (
        <div className="row wrap">
          <Field label="Personagem"><Sel value={c.char} onChange={(v) => set({ char: v, expression: exprOpts(v)[0]?.value ?? 'normal' })} options={chars} placeholder="—" /></Field>
          <Field label="Expressão">
            {exprOpts(c.char).length ? <Sel value={c.expression} onChange={(v) => set({ expression: v })} options={exprOpts(c.char)} /> : <input className="in" value={c.expression} onChange={(e) => set({ expression: e.target.value }, 'ex')} />}
          </Field>
          <Field label="X (%)"><Num value={c.x} step={1} onChange={(v) => set({ x: v }, 'x')} /></Field>
          <Field label="Y (%)"><Num value={c.y} step={1} onChange={(v) => set({ y: v }, 'y')} /></Field>
          <Field label="Escala"><Num value={c.scale} step={0.1} min={0.1} onChange={(v) => set({ scale: v }, 'sc')} /></Field>
          <div className="hint grow">Dica: arraste o personagem no palco acima.</div>
        </div>
      );
    case 'hide':
      return <Field label="Personagem"><Sel value={c.char} onChange={(v) => set({ char: v })} options={chars} placeholder="—" /></Field>;
    case 'expr':
      return (
        <div className="row wrap">
          <Field label="Personagem"><Sel value={c.char} onChange={(v) => set({ char: v, expression: exprOpts(v)[0]?.value ?? 'normal' })} options={chars} placeholder="—" /></Field>
          <Field label="Expressão">
            {exprOpts(c.char).length ? <Sel value={c.expression} onChange={(v) => set({ expression: v })} options={exprOpts(c.char)} /> : <input className="in" value={c.expression} onChange={(e) => set({ expression: e.target.value }, 'ex')} />}
          </Field>
        </div>
      );
    case 'music':
    case 'ambient':
      return (
        <div className="row wrap">
          <Field label="Ação"><Sel value={c.action} onChange={(v) => set({ action: v })} options={[{ value: 'play', label: 'tocar' }, { value: 'stop', label: 'parar' }]} /></Field>
          {c.action === 'play' && <Field label="Áudio" grow><Sel value={c.asset ?? ''} onChange={(v) => set({ asset: v || undefined })} options={audios} placeholder="—" /></Field>}
          <Field label="Fade (s)"><Num value={c.fade} step={0.5} min={0} onChange={(v) => set({ fade: v }, 'fd')} /></Field>
        </div>
      );
    case 'sfx':
      return <Field label="Áudio"><Sel value={c.asset} onChange={(v) => set({ asset: v })} options={audios} placeholder="—" /></Field>;
    case 'set':
      return <AssignEditor a={c.assign} vars={p.variables} onChange={(a) => set({ assign: a }, 'as')} />;
    case 'if':
      return (
        <div className="stack">
          <CondEditor required cond={c.cond} vars={p.variables} onChange={(cond) => set({ cond: cond ?? { all: [] } }, 'cd')} />
          <div className="row wrap">
            <Field label="Se verdadeiro, ir para" grow><Sel value={c.then} onChange={(v) => set({ then: v })} options={scenes} placeholder="— escolha —" /></Field>
            <Field label="Senão" grow><Sel value={c.else ?? ''} onChange={(v) => set({ else: v || undefined })} options={scenes} placeholder="continuar nesta cena" /></Field>
          </div>
        </div>
      );
    case 'goto':
      return <Field label="Cena"><Sel value={c.scene} onChange={(v) => set({ scene: v })} options={scenes} placeholder="— escolha —" /></Field>;
    case 'fx':
      return (
        <div className="row wrap">
          <Field label="Efeito"><Sel value={c.effect} onChange={(v) => set({ effect: v })} options={[{ value: 'shake', label: 'tremer' }, { value: 'flash', label: 'flash' }, { value: 'fade-out', label: 'escurecer' }, { value: 'fade-in', label: 'clarear' }]} /></Field>
          <Field label="Duração (s)"><Num value={c.duration} step={0.1} min={0} onChange={(v) => set({ duration: v }, 'dur')} /></Field>
        </div>
      );
    case 'curtain':
      return (
        <div className="row wrap">
          <Field label="Tipo"><Sel value={c.kind} onChange={(v) => set({ kind: v })} options={[{ value: 'fade', label: 'fade pelo preto' }, { value: 'wipe-left', label: 'cortina ←' }, { value: 'wipe-right', label: 'cortina →' }]} /></Field>
          <Field label="Duração (s)"><Num value={c.duration} step={0.1} min={0.2} onChange={(v) => set({ duration: v }, 'dur')} /></Field>
          <div className="hint grow">Os comandos seguintes (fundo, personagens…) aparecem quando a tela está coberta.</div>
        </div>
      );
    case 'end':
      return <div className="hint">A história termina aqui.</div>;
    case 'choice':
      return (
        <div className="stack">
          {c.options.map((o, i) => (
            <div className="opt" key={i}>
              <div className="row">
                <input className="in grow" placeholder={`Opção ${i + 1}`} value={o.text[lang] ?? ''}
                  onChange={(e) => mut((cmd) => { if (cmd.t === 'choice') cmd.options[i].text[lang] = e.target.value; }, `ot${i}` + c.id)} />
                <Sel value={o.goto} onChange={(v) => mut((cmd) => { if (cmd.t === 'choice') cmd.options[i].goto = v; })} options={scenes} placeholder="→ cena" />
                <button className="mini" title="Remover opção" disabled={c.options.length < 2}
                  onClick={() => mut((cmd) => { if (cmd.t === 'choice') cmd.options.splice(i, 1); })}>✕</button>
              </div>
              <details>
                <summary>Condição para aparecer{o.if ? ' ●' : ''}</summary>
                <CondEditor cond={o.if} vars={p.variables} onChange={(cond) => mut((cmd) => { if (cmd.t === 'choice') cmd.options[i].if = cond; })} />
              </details>
              <details>
                <summary>Ao escolher, alterar variáveis{o.set?.length ? ` (${o.set.length})` : ''}</summary>
                <div className="stack">
                  {(o.set ?? []).map((a, k) => (
                    <AssignEditor key={k} a={a} vars={p.variables}
                      onChange={(na) => mut((cmd) => { if (cmd.t === 'choice') cmd.options[i].set![k] = na; })}
                      onRemove={() => mut((cmd) => { if (cmd.t === 'choice') cmd.options[i].set!.splice(k, 1); })} />
                  ))}
                  {p.variables.length > 0 && (
                    <button className="mini wide" onClick={() => mut((cmd) => {
                      if (cmd.t !== 'choice') return;
                      const v = p.variables[0];
                      (cmd.options[i].set ??= []).push({ var: v.name, op: v.type === 'list' ? 'push' : '=', value: defaultFor(v.type === 'list' ? 'text' : v.type) });
                    })}>+ alteração</button>
                  )}
                  {p.variables.length === 0 && <div className="hint">Crie variáveis na aba “Variáveis”.</div>}
                </div>
              </details>
            </div>
          ))}
          <button className="mini wide" onClick={() => mut((cmd) => { if (cmd.t === 'choice') cmd.options.push({ text: { [lang]: '' }, goto: '' }); })}>+ opção</button>
        </div>
      );
  }
}
