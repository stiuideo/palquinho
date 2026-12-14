// Comandos da cena → texto do roteiro (uma linha por comando).

import type { Assign, Command, Cond, Project, Value } from '../types';
import { escText, fold, num, quote, refName, splitSpeaker } from './text';

export const BG_WORDS = { cut: 'corte', dissolve: 'dissolver', 'slide-left': 'deslizar-esquerda', 'slide-right': 'deslizar-direita' } as const;
export const FX_WORDS = { shake: 'tremer', flash: 'flash', 'fade-out': 'escurecer', 'fade-in': 'clarear' } as const;
export const CURTAIN_WORDS = { fade: 'escurecer', 'wipe-left': 'esquerda', 'wipe-right': 'direita' } as const;
/** Valores que não aparecem no texto quando são o padrão. */
export const DEFAULTS = { bgDuration: 0.5, fade: 1, fx: 0.5, curtain: 1, x: 50, y: 0, scale: 1 } as const;

export function valueText(v: Value | undefined, type?: string): string {
  if (typeof v === 'number') return num(v);
  if (typeof v === 'boolean') return v ? 'verdadeiro' : 'falso';
  if (Array.isArray(v)) return quote(v.join(', '), true);
  if (v === undefined) return '?';
  return type === 'list' && /^[\p{L}\p{N}_-]+$/u.test(v) && !/^(e|ou|nao|não|tem)$/i.test(v) ? v : quote(v, true);
}

const varName = (p: Project, id: string) => p.variables.find((v) => v.id === id)?.name ?? '?';
const varType = (p: Project, id: string) => p.variables.find((v) => v.id === id)?.type;

const OPS = { '==': '==', '!=': '!=', '>': '>', '>=': '>=', '<': '<', '<=': '<=', has: 'tem', '!has': 'não tem' } as const;

export function condText(p: Project, c: Cond, top = true): string {
  if ('not' in c) return `não (${condText(p, c.not, true)})`;
  if ('all' in c || 'any' in c) {
    const list = 'all' in c ? c.all : c.any;
    if (!list.length) return '?';
    const text = list.map((x) => condText(p, x, false)).join('all' in c ? ' e ' : ' ou ');
    return top || list.length === 1 ? text : `(${text})`;
  }
  return `${varName(p, c.var)} ${OPS[c.op]} ${valueText(c.value, varType(p, c.var))}`;
}

export function assignText(p: Project, a: Assign): string {
  const name = varName(p, a.var);
  if (a.op === 'toggle') return `${name} alterna`;
  return `${name} ${a.op} ${valueText(a.value, varType(p, a.var))}`;
}

const dur = (d: number, def: number) => (d === def ? '' : ` ${num(d)}`);

/** Uma fala/narração; "Ana (sorrindo): …" quando vem logo depois de trocar a expressão. */
function sayLine(p: Project, c: Extract<Command, { t: 'say' }>, expr?: string): string {
  const text = escText(c.text[p.defaultLanguage] ?? Object.values(c.text)[0] ?? '');
  if (c.who === null) {
    // Narração que pareceria outra coisa (comando, fala de alguém) ganha ":" na frente.
    const sp = splitSpeaker(text);
    const risky = !text || /^[[~?:]/.test(text)
      || (!!sp && (sp.expr !== undefined || sp.name === '?' || p.characters.some((ch) => fold(ch.name.trim()) === fold(sp.name))));
    return risky ? `: ${text}` : text;
  }
  const ch = p.characters.find((x) => x.id === c.who);
  if (!ch) return `?: ${text}`;
  return `${ch.name}${expr ? ` (${expr})` : ''}: ${text}`;
}

function line(p: Project, c: Command): string {
  const chars = p.characters;
  const img = p.assets.filter((a) => a.kind === 'image');
  const aud = p.assets.filter((a) => a.kind === 'audio');
  const scenes = p.scenes;
  const expr = (e: string) => (e ? e : '?');
  switch (c.t) {
    case 'say': return sayLine(p, c);
    case 'bg': {
      const tr = c.transition === 'cut' && c.duration === DEFAULTS.bgDuration ? '' : ` | ${BG_WORDS[c.transition]}${dur(c.duration, DEFAULTS.bgDuration)}`;
      return `[fundo ${refName(img, c.asset)}${tr}]`;
    }
    case 'show': {
      const pos = c.x === DEFAULTS.x && c.y === DEFAULTS.y && c.scale === DEFAULTS.scale ? ''
        : ` | x ${num(c.x)} y ${num(c.y)}${c.scale === DEFAULTS.scale ? '' : ` escala ${num(c.scale)}`}`;
      return `[mostrar ${refName(chars, c.char)}, ${expr(c.expression)}${pos}]`;
    }
    case 'hide': return `[ocultar ${refName(chars, c.char)}]`;
    case 'expr': return `[expressão ${refName(chars, c.char)}, ${expr(c.expression)}]`;
    case 'music':
    case 'ambient': {
      const word = c.t === 'music' ? 'música' : 'ambiente';
      const f = c.fade === DEFAULTS.fade ? '' : ` | ${num(c.fade)}s`;
      return c.action === 'stop' ? `[parar ${word}${f}]` : `[${word} ${refName(aud, c.asset)}${f}]`;
    }
    case 'sfx': return `[efeito ${refName(aud, c.asset)}]`;
    case 'set': return `~ ${assignText(p, c.assign)}`;
    case 'if': {
      const els = c.else === null ? '' : ` | senão -> ${refName(scenes, c.else)}`;
      return `[se ${condText(p, c.cond)} -> ${refName(scenes, c.then)}${els}]`;
    }
    case 'goto': return `[ir ${refName(scenes, c.scene)}]`;
    case 'fx': return `[${FX_WORDS[c.effect]}${dur(c.duration, DEFAULTS.fx)}]`;
    case 'curtain': return `[cortina${c.kind === 'fade' && c.duration === DEFAULTS.curtain ? '' : ` ${CURTAIN_WORDS[c.kind]}${dur(c.duration, DEFAULTS.curtain)}`}]`;
    case 'end': return '[fim]';
    case 'choice':
      return c.options.map((o) => {
        const text = o.text[p.defaultLanguage] ?? Object.values(o.text)[0] ?? '';
        const t = quote(text, !text);
        const cond = o.if ? ` | se ${condText(p, o.if)}` : '';
        const set = o.set?.length ? ` | ~ ${o.set.map((a) => assignText(p, a)).join('; ')}` : '';
        return `? ${t} -> ${refName(scenes, o.goto)}${cond}${set}`;
      }).join('\n');
  }
}

/** Texto do roteiro da cena. Escolhas seguidas são separadas por uma linha em branco. */
export function sceneToScript(p: Project, sceneId: string): string {
  const cmds = p.scenes.find((s) => s.id === sceneId)?.commands ?? [];
  const out: string[] = [];
  for (let i = 0; i < cmds.length; i++) {
    const c = cmds[i]!;
    const next = cmds[i + 1];
    if (c.t === 'expr' && next?.t === 'say' && next.who === c.char && c.expression && p.characters.some((x) => x.id === c.char)) {
      out.push(sayLine(p, next, c.expression));
      i++;
      continue;
    }
    if (c.t === 'choice' && cmds[i - 1]?.t === 'choice') out.push('');
    out.push(line(p, c));
  }
  return out.join('\n');
}
