import type { Command, Project } from '../../shared/types';
import { AssetSelect } from './AssetSelect';
import { Field, Num, Pick } from './Fields';
import { AssignRow, CondEditor, newAssign, newCond } from './LogicEditors';
import { describeCond } from '../../shared/conditions';

type Patch = (patch: Record<string, unknown>) => void;

const TRANSITIONS = [
  { value: 'cut', label: 'corte seco' }, { value: 'dissolve', label: 'dissolver' },
  { value: 'slide-left', label: 'deslizar ←' }, { value: 'slide-right', label: 'deslizar →' },
] as const;
const FX = [
  { value: 'shake', label: 'tremer' }, { value: 'flash', label: 'flash' },
  { value: 'fade-out', label: 'escurecer' }, { value: 'fade-in', label: 'clarear' },
] as const;
const CURTAINS = [
  { value: 'fade', label: 'escurecer' }, { value: 'wipe-left', label: 'cortina ←' }, { value: 'wipe-right', label: 'cortina →' },
] as const;

const NARRATOR = '__narrador';

/** Campos do card de um comando, conforme o tipo. */
export function CommandForm({ p, c, set }: { p: Project; c: Command; set: Patch }) {
  const charOptions = (pending: boolean) => [
    ...(pending ? [{ value: '', label: '— escolha —' }] : []),
    ...p.characters.map((x) => ({ value: x.id, label: x.name })),
  ];
  const exprOptions = (charId: string, current: string) => {
    const list = p.characters.find((x) => x.id === charId)?.sprites.map((s) => s.expression) ?? [];
    return [...(list.includes(current) ? [] : [{ value: current, label: '— escolha —' }]), ...list.map((e) => ({ value: e, label: e }))];
  };
  const firstExpr = (charId: string) => p.characters.find((x) => x.id === charId)?.sprites[0]?.expression ?? '';

  switch (c.t) {
    case 'say': {
      const lang = p.defaultLanguage;
      const who = c.who === null ? NARRATOR : c.who;
      return (
        <>
          <Pick label="Quem fala" value={who} onChange={(v) => set({ who: v === NARRATOR ? null : v })}
            options={[...(c.who === '' || (c.who !== null && !p.characters.some((x) => x.id === c.who)) ? [{ value: c.who ?? '', label: '— escolha —' }] : []),
              { value: NARRATOR, label: 'Narrador' }, ...p.characters.map((x) => ({ value: x.id, label: x.name }))]} />
          <Field label="Texto">
            <textarea className="in" aria-label="Texto" rows={3} value={c.text[lang] ?? ''} placeholder="O que é dito…"
              onChange={(e) => set({ text: { ...c.text, [lang]: e.target.value } })} />
          </Field>
        </>
      );
    }
    case 'bg':
      return (
        <>
          <Field label="Imagem do fundo"><AssetSelect kind="image" label="Imagem do fundo" value={c.asset} onChange={(asset) => set({ asset })} /></Field>
          <div className="row" style={{ gap: 8 }}>
            <Pick label="Transição" value={c.transition} options={[...TRANSITIONS]} onChange={(transition) => set({ transition })} />
            {c.transition !== 'cut' && <Num label="Duração" unit="s" value={c.duration} onChange={(duration) => set({ duration })} />}
          </div>
        </>
      );
    case 'show':
      return (
        <>
          <div className="row" style={{ gap: 8 }}>
            <Pick label="Personagem" value={c.char} options={charOptions(!p.characters.some((x) => x.id === c.char))}
              onChange={(char) => set({ char, expression: firstExpr(char) })} />
            <Pick label="Expressão" value={c.expression} options={exprOptions(c.char, c.expression)} onChange={(expression) => set({ expression })} />
          </div>
          <div className="row" style={{ gap: 8 }}>
            <Num label="Posição horizontal" unit="%" value={c.x} min={0} max={100} step={1} onChange={(x) => set({ x })} />
            <Num label="Altura" unit="%" value={c.y} min={-50} max={50} step={1} onChange={(y) => set({ y })} />
          </div>
        </>
      );
    case 'hide':
      return <Pick label="Personagem" value={c.char} options={charOptions(!p.characters.some((x) => x.id === c.char))} onChange={(char) => set({ char })} />;
    case 'expr':
      return (
        <div className="row" style={{ gap: 8 }}>
          <Pick label="Personagem" value={c.char} options={charOptions(!p.characters.some((x) => x.id === c.char))}
            onChange={(char) => set({ char, expression: firstExpr(char) })} />
          <Pick label="Expressão" value={c.expression} options={exprOptions(c.char, c.expression)} onChange={(expression) => set({ expression })} />
        </div>
      );
    case 'music':
    case 'ambient': {
      const what = c.t === 'music' ? 'Música' : 'Som ambiente';
      return (
        <>
          <Pick label="Ação" value={c.action} onChange={(action) => set({ action })}
            options={[{ value: 'play', label: 'Tocar' }, { value: 'stop', label: 'Parar' }]} />
          {c.action === 'play' && <Field label={what}><AssetSelect kind="audio" label={what} value={c.asset} onChange={(asset) => set({ asset })} /></Field>}
          <Num label={c.action === 'play' ? 'Entrada gradual' : 'Saída gradual'} unit="s" value={c.fade} onChange={(fade) => set({ fade })} />
        </>
      );
    }
    case 'sfx':
      return <Field label="Efeito sonoro"><AssetSelect kind="audio" label="Efeito sonoro" value={c.asset} onChange={(asset) => set({ asset })} /></Field>;
    case 'goto':
      return (
        <Pick label="Cena de destino" value={c.scene} onChange={(scene) => set({ scene })}
          options={[...(p.scenes.some((s) => s.id === c.scene) ? [] : [{ value: '', label: '— escolha —' }]), ...p.scenes.map((s) => ({ value: s.id, label: s.name || 'sem nome' }))]} />
      );
    case 'fx':
      return (
        <div className="row" style={{ gap: 8 }}>
          <Pick label="Efeito" value={c.effect} options={[...FX]} onChange={(effect) => set({ effect })} />
          <Num label="Duração" unit="s" value={c.duration} onChange={(duration) => set({ duration })} />
        </div>
      );
    case 'curtain':
      return (
        <>
          <div className="row" style={{ gap: 8 }}>
            <Pick label="Cortina" value={c.kind} options={[...CURTAINS]} onChange={(kind) => set({ kind })} />
            <Num label="Duração" unit="s" value={c.duration} onChange={(duration) => set({ duration })} />
          </div>
          <div className="hint" style={{ fontSize: 12 }}>Cobre a tela, troca o que estiver por trás e descobre. Use na passagem entre cenas.</div>
        </>
      );
    case 'end':
      return <div className="hint" style={{ fontSize: 13 }}>O jogo termina aqui e o jogador volta ao menu inicial.</div>;
    case 'set':
      return <AssignRow p={p} a={c.assign} onChange={(assign) => set({ assign })} />;
    case 'if': {
      const scenes = p.scenes.map((s) => ({ value: s.id, label: s.name || 'sem nome' }));
      const pend = (id: string | null) => (p.scenes.some((s) => s.id === id) ? [] : [{ value: id ?? '', label: '— escolha —' }]);
      return (
        <>
          <CondEditor p={p} cond={c.cond} onChange={(cond) => set({ cond })} />
          <div className="cmd-words"><b>Se:</b> {describeCond(p, c.cond)}</div>
          <Pick label="Se valer, vai para" value={c.then} options={[...pend(c.then), ...scenes]} onChange={(then) => set({ then })} />
          {c.else === null ? (
            <button className="mini" style={{ alignSelf: 'flex-start' }} onClick={() => set({ else: '' })}>+ senão vai para…</button>
          ) : (
            <div className="row" style={{ gap: 8, alignItems: 'flex-end' }}>
              <Pick label="Senão, vai para" value={c.else} options={[...pend(c.else), ...scenes]} onChange={(e) => set({ else: e })} />
              <button className="mini" onClick={() => set({ else: null })}>Tirar senão</button>
            </div>
          )}
          {c.else === null && <div className="hint" style={{ fontSize: 12 }}>Sem “senão”, quando a condição não vale a cena segue para o próximo comando.</div>}
        </>
      );
    }
    case 'choice': {
      const lang = p.defaultLanguage;
      const scenes = p.scenes.map((s) => ({ value: s.id, label: s.name || 'sem nome' }));
      const setOpt = (i: number, patch: Record<string, unknown>) => set({ options: c.options.map((o, j) => (j === i ? { ...o, ...patch } : o)) });
      const dropKey = (i: number, key: 'if' | 'set') => set({ options: c.options.map((o, j) => { if (j !== i) return o; const { [key]: _gone, ...rest } = o; return rest; }) });
      return (
        <>
          {c.options.map((o, i) => (
            <div key={i} data-option={i + 1} style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: 8, border: '2px solid var(--tinta)', borderRadius: 6, background: 'var(--papel)' }}>
              <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                <input className="in" aria-label={`Texto da opção ${i + 1}`} placeholder={`Opção ${i + 1}`} value={o.text[lang] ?? ''}
                  onChange={(e) => setOpt(i, { text: { ...o.text, [lang]: e.target.value } })} />
                <select className="in" style={{ width: 150, flex: 'none' }} aria-label={`Destino da opção ${i + 1}`} value={o.goto}
                  onChange={(e) => setOpt(i, { goto: e.target.value })}>
                  {!p.scenes.some((s) => s.id === o.goto) && <option value="">— destino —</option>}
                  {scenes.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
                <button className="mini" aria-label={`Remover opção ${i + 1}`} disabled={c.options.length === 1}
                  onClick={() => set({ options: c.options.filter((_, j) => j !== i) })}>×</button>
              </div>
              {o.if ? (
                <>
                  <span className="lab" style={{ margin: 0 }}>Só aparece se</span>
                  <CondEditor p={p} cond={o.if} onChange={(cond) => setOpt(i, { if: cond })} />
                  <button className="mini" style={{ alignSelf: 'flex-start' }} onClick={() => dropKey(i, 'if')}>Remover condição</button>
                </>
              ) : (
                <button className="mini" style={{ alignSelf: 'flex-start' }} onClick={() => setOpt(i, { if: newCond(p) })}>+ só aparece se…</button>
              )}
              {(o.set ?? []).length > 0 && <span className="lab" style={{ margin: 0 }}>Ao escolher</span>}
              {(o.set ?? []).map((a, k) => (
                <AssignRow key={k} p={p} a={a} onChange={(na) => setOpt(i, { set: (o.set ?? []).map((x, j) => (j === k ? na : x)) })}
                  onRemove={() => ((o.set ?? []).length === 1 ? dropKey(i, 'set') : setOpt(i, { set: (o.set ?? []).filter((_, j) => j !== k) }))} />
              ))}
              <button className="mini" style={{ alignSelf: 'flex-start' }} disabled={p.variables.length === 0}
                onClick={() => setOpt(i, { set: [...(o.set ?? []), newAssign(p)] })}>+ alteração ao escolher</button>
            </div>
          ))}
          <button className="mini" style={{ alignSelf: 'flex-start' }}
            onClick={() => set({ options: [...c.options, { text: { [lang]: '' }, goto: '' }] })}>+ opção</button>
        </>
      );
    }
  }
}
