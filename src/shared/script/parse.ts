// Texto do roteiro → comandos da cena. Linhas com erro não viram comando e ganham uma mensagem.

import type { ChoiceOption, Command, Project } from '../types';
import { uid } from '../util';
import { parseAssign, parseAssigns, parseCond, ScriptError } from './parse-cond';
import { BG_WORDS, CURTAIN_WORDS, DEFAULTS, FX_WORDS } from './serialize';
import { fold, readNum, resolveRef, splitLast, splitSpeaker, splitTop, unescText, unquote } from './text';

export interface ScriptProblem { line: number; message: string }
export interface ParsedScript {
  commands: Command[];
  errors: ScriptProblem[];
  /** Linha (contando de 1) onde começa cada comando. */
  lines: number[];
}

type NoId<T> = T extends unknown ? Omit<T, 'id'> : never;
type Cmd = NoId<Command>;

const invert = <K extends string>(o: Record<K, string>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [fold(v as string), k])) as Record<string, K>;
const BG = invert(BG_WORDS);
const FX = invert(FX_WORDS);
const CURTAIN = invert(CURTAIN_WORDS);

function ref(list: { id: string; name: string }[], raw: string, what: string): string {
  const r = resolveRef(list, raw, what);
  if ('error' in r) throw new ScriptError(r.error);
  return r.id;
}
function dur(raw: string | undefined, def: number): number {
  if (raw === undefined || !raw.trim()) return def;
  const n = readNum(raw);
  if (n === null || n < 0) throw new ScriptError(`“${raw.trim()}” não é uma duração (use 0,5 ou 2s).`);
  return n;
}
/** Expressão de um personagem: "?" = a escolher; nome desconhecido = erro. */
function expression(p: Project, charId: string, raw: string | undefined): string {
  const ch = p.characters.find((c) => c.id === charId);
  const t = unquote(raw ?? '');
  if (!raw || !raw.trim()) return ch?.sprites[0]?.expression ?? '';
  if (t === '?') return '';
  if (!ch) return t;
  const hit = ch.sprites.find((s) => fold(s.expression) === fold(t));
  if (!hit) throw new ScriptError(`${ch.name} não tem a expressão “${t}” (tem: ${ch.sprites.map((s) => s.expression).join(', ')}).`);
  return hit.expression;
}
/** "Ana, sorrindo" → [personagem, expressão?] */
function charAndExpr(s: string): [string, string | undefined] {
  const parts = splitLast(s, ',');
  return parts ? [parts[0], parts[1]] : [s, undefined];
}

function bracket(p: Project, inner: string): Cmd {
  const segs = splitTop(inner, '|').map((x) => x.trim());
  const head = segs[0]!;
  const sp = head.indexOf(' ');
  const word = fold(sp < 0 ? head : head.slice(0, sp));
  const arg = sp < 0 ? '' : head.slice(sp + 1).trim();
  const extra = segs.slice(1);
  const img = p.assets.filter((a) => a.kind === 'image');
  const aud = p.assets.filter((a) => a.kind === 'audio');
  const noExtra = () => { if (extra.length) throw new ScriptError(`[${word}] não usa “|”.`); };
  const needArg = (what: string) => { if (!arg) throw new ScriptError(`Falta ${what} (use ? para deixar a escolher).`); };

  switch (word) {
    case 'fundo': {
      needArg('a imagem do fundo');
      if (extra.length > 1) throw new ScriptError('Use [fundo Imagem | transição duração].');
      const [tw, d] = (extra[0] ?? '').split(/\s+/).filter(Boolean);
      const transition = tw ? BG[fold(tw)] : 'cut';
      if (!transition) throw new ScriptError(`Transição “${tw}” não existe (corte, dissolver, deslizar-esquerda, deslizar-direita).`);
      return { t: 'bg', asset: ref(img, arg, 'da imagem') || null, transition, duration: dur(d, DEFAULTS.bgDuration) };
    }
    case 'mostrar': {
      needArg('o personagem');
      const [c, e] = charAndExpr(arg);
      const char = ref(p.characters, c, 'do personagem');
      const pos: { x: number; y: number; scale: number } = { x: DEFAULTS.x, y: DEFAULTS.y, scale: DEFAULTS.scale };
      if (extra.length > 1) throw new ScriptError('Use [mostrar Ana, expressão | x 70 y 0 escala 1].');
      const toks = (extra[0] ?? '').split(/\s+/).filter(Boolean);
      for (let k = 0; k < toks.length; k += 2) {
        const key = fold(toks[k]!);
        const n = readNum(toks[k + 1] ?? '');
        if (!['x', 'y', 'escala'].includes(key) || n === null) throw new ScriptError('Posição: x (0 a 100), y e escala, ex.: x 70 y 0.');
        pos[key === 'escala' ? 'scale' : (key as 'x' | 'y')] = n;
      }
      return { t: 'show', char, expression: expression(p, char, e), ...pos };
    }
    case 'ocultar': needArg('o personagem'); noExtra(); return { t: 'hide', char: ref(p.characters, arg, 'do personagem') };
    case 'expressao': {
      needArg('o personagem');
      noExtra();
      const [c, e] = charAndExpr(arg);
      if (e === undefined) throw new ScriptError('Use [expressão Ana, sorrindo].');
      const char = ref(p.characters, c, 'do personagem');
      return { t: 'expr', char, expression: expression(p, char, e) };
    }
    case 'musica':
    case 'ambiente': {
      needArg(word === 'musica' ? 'a música' : 'o som ambiente');
      if (extra.length > 1) throw new ScriptError(`Use [${word === 'musica' ? 'música' : 'ambiente'} Nome | 2s].`);
      return { t: word === 'musica' ? 'music' : 'ambient', action: 'play', asset: ref(aud, arg, 'do áudio') || null, fade: dur(extra[0], DEFAULTS.fade) };
    }
    case 'parar': {
      const what = fold(arg);
      if (what !== 'musica' && what !== 'ambiente') throw new ScriptError('Use [parar música] ou [parar ambiente].');
      if (extra.length > 1) throw new ScriptError('Use [parar música | 2s].');
      return { t: what === 'musica' ? 'music' : 'ambient', action: 'stop', asset: null, fade: dur(extra[0], DEFAULTS.fade) };
    }
    case 'efeito': needArg('o efeito sonoro'); noExtra(); return { t: 'sfx', asset: ref(aud, arg, 'do áudio') || null };
    case 'ir': needArg('a cena'); noExtra(); return { t: 'goto', scene: ref(p.scenes, arg, 'da cena') };
    case 'fim': if (arg) throw new ScriptError('[fim] não leva nada depois.'); noExtra(); return { t: 'end' };
    case 'cortina': {
      noExtra();
      const [k, d] = arg.split(/\s+/).filter(Boolean);
      const kind = k ? CURTAIN[fold(k)] : 'fade';
      if (!kind) throw new ScriptError(`Cortina “${k}” não existe (escurecer, esquerda, direita).`);
      return { t: 'curtain', kind, duration: dur(d, DEFAULTS.curtain) };
    }
    case 'se': {
      const main = splitLast(head.slice(sp + 1), '->');
      if (sp < 0 || !main) throw new ScriptError('Use [se condição -> Cena | senão -> Outra].');
      let els: string | null = null;
      if (extra.length > 1) throw new ScriptError('Só cabe um “| senão -> Cena”.');
      if (extra[0] !== undefined) {
        const m = /^sen[aã]o\s*->(.*)$/i.exec(extra[0]);
        if (!m) throw new ScriptError('Depois do “|”, escreva senão -> Cena.');
        els = ref(p.scenes, m[1]!, 'da cena');
      }
      return { t: 'if', cond: parseCond(p, main[0]), then: ref(p.scenes, main[1], 'da cena'), else: els };
    }
    default:
      if (word in FX) {
        noExtra();
        return { t: 'fx', effect: FX[word]!, duration: dur(arg || undefined, DEFAULTS.fx) };
      }
      throw new ScriptError(`Comando [${word}] não existe.`);
  }
}

function option(p: Project, body: string): ChoiceOption {
  const segs = splitTop(body, '|').map((x) => x.trim());
  const main = splitLast(segs[0]!, '->');
  if (!main) throw new ScriptError('Opção de escolha: ? texto -> Cena (use -> ? para deixar a escolher).');
  const o: ChoiceOption = { text: { [p.defaultLanguage]: unquote(main[0]) }, goto: ref(p.scenes, main[1], 'da cena') };
  for (const seg of segs.slice(1)) {
    if (/^se\s/i.test(seg)) {
      if (o.if) throw new ScriptError('A opção já tem uma condição.');
      o.if = parseCond(p, seg.slice(2));
    } else if (seg.startsWith('~')) {
      o.set = [...(o.set ?? []), ...parseAssigns(p, seg.slice(1))];
    } else throw new ScriptError('Depois do “|” vem “se condição” ou “~ alterações”.');
  }
  return o;
}

/** Lê o roteiro inteiro. Ids são novos; use reuseIds para manter os da versão anterior. */
export function parseScript(p: Project, text: string): ParsedScript {
  const commands: Command[] = [];
  const errors: ScriptProblem[] = [];
  const lines: number[] = [];
  const push = (c: Cmd, line: number) => { commands.push({ ...c, id: uid('k_') } as Command); lines.push(line); };
  let choice: Extract<Command, { t: 'choice' }> | null = null;

  text.split('\n').forEach((rawLine, idx) => {
    const n = idx + 1;
    const ln = rawLine.trim();
    if (!ln) { choice = null; return; }
    try {
      if (ln.startsWith('?') && !ln.startsWith('?:') && !/^\?\s*:/.test(ln)) {
        const opt = option(p, ln.slice(1).trim());
        if (choice) choice.options.push(opt);
        else {
          choice = { id: uid('k_'), t: 'choice', options: [opt] };
          commands.push(choice);
          lines.push(n);
        }
        return;
      }
      choice = null;
      if (ln.startsWith('[')) {
        if (!ln.endsWith(']')) throw new ScriptError('Falta fechar o colchete “]”.');
        push(bracket(p, ln.slice(1, -1).trim()), n);
      } else if (ln.startsWith('~')) {
        push({ t: 'set', assign: parseAssign(p, ln.slice(1)) }, n);
      } else if (ln.startsWith(':')) {
        push({ t: 'say', who: null, text: { [p.defaultLanguage]: unescText(ln.slice(1).replace(/^ /, '')) } }, n);
      } else {
        const sp = splitSpeaker(ln);
        const ch = sp && sp.name !== '?' ? p.characters.find((c) => fold(c.name.trim()) === fold(sp.name)) : undefined;
        if (sp && (sp.name === '?' || ch || sp.expr !== undefined)) {
          if (sp.expr !== undefined && !ch) throw new ScriptError(sp.name === '?' ? 'Fala sem personagem não tem expressão.' : `Não existe o personagem “${sp.name}”.`);
          const text = { [p.defaultLanguage]: unescText(sp.rest) };
          if (ch && sp.expr !== undefined) push({ t: 'expr', char: ch.id, expression: expression(p, ch.id, sp.expr) }, n);
          push({ t: 'say', who: ch ? ch.id : '', text }, n);
        } else {
          push({ t: 'say', who: null, text: { [p.defaultLanguage]: unescText(ln) } }, n);
        }
      }
    } catch (e) {
      if (!(e instanceof ScriptError)) throw e;
      choice = null;
      errors.push({ line: n, message: e.message });
    }
  });
  return { commands, errors, lines };
}

/**
 * Reaproveita os ids (e os textos de outros idiomas) dos comandos antigos quando o comando
 * na mesma posição é do mesmo tipo — assim seleção, cards recolhidos e traduções não se perdem.
 */
export function reuseIds(old: Command[], next: Command[]): Command[] {
  return next.map((c, i) => {
    const o = old[i];
    if (!o || o.t !== c.t) return c;
    if (c.t === 'say' && o.t === 'say') return { ...c, id: o.id, text: { ...o.text, ...c.text } };
    if (c.t === 'choice' && o.t === 'choice') {
      return { ...c, id: o.id, options: c.options.map((op, k) => ({ ...op, text: { ...(o.options[k]?.text ?? {}), ...op.text } })) };
    }
    return { ...c, id: o.id };
  });
}
