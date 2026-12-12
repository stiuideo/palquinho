import type { Command, Project } from '../../shared/types';
import { AssetSelect } from './AssetSelect';
import { Field, Num, Pick } from './Fields';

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
    default:
      return <div className="hint" style={{ fontSize: 13 }}>Este comando será editado em blocos na próxima parte da fatia. Ele continua na cena como está.</div>;
  }
}
