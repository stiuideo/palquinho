// Operações puras sobre os comandos de uma cena (criar, mudar, mover, duplicar, excluir, pendências).

import { condVarsExist, defaultAssign, defaultRule, describeAssign, describeCond, ruleCount } from './conditions';
import type { Command, CommandType, Project } from './types';
import { uid } from './util';

export interface CommandKind {
  id: CommandType;
  label: string;
  group: 'Texto' | 'Palco' | 'Áudio' | 'Lógica' | 'Efeitos' | 'Fim';
  /** Cor da etiqueta do tipo no card. */
  color: string;
  /** Tem card editável nesta versão do editor. */
  editable: boolean;
}

const SAND = '#E3D3A8';
export const COMMAND_KINDS: CommandKind[] = [
  { id: 'say', label: 'Fala / narração', group: 'Texto', color: '#E59AA4', editable: true },
  { id: 'bg', label: 'Trocar fundo', group: 'Palco', color: '#7FA8C9', editable: true },
  { id: 'show', label: 'Mostrar personagem', group: 'Palco', color: '#8DB596', editable: true },
  { id: 'hide', label: 'Ocultar personagem', group: 'Palco', color: '#8DB596', editable: true },
  { id: 'expr', label: 'Trocar expressão', group: 'Palco', color: '#8DB596', editable: true },
  { id: 'music', label: 'Música', group: 'Áudio', color: '#A99BC9', editable: true },
  { id: 'ambient', label: 'Som ambiente', group: 'Áudio', color: '#A99BC9', editable: true },
  { id: 'sfx', label: 'Efeito sonoro', group: 'Áudio', color: '#A99BC9', editable: true },
  { id: 'choice', label: 'Escolha', group: 'Lógica', color: '#EBC25B', editable: true },
  { id: 'set', label: 'Definir variável', group: 'Lógica', color: '#E5876A', editable: true },
  { id: 'if', label: 'Condição (se/senão)', group: 'Lógica', color: '#A99BC9', editable: true },
  { id: 'goto', label: 'Ir para cena', group: 'Lógica', color: SAND, editable: true },
  { id: 'fx', label: 'Efeito de tela', group: 'Efeitos', color: SAND, editable: true },
  { id: 'curtain', label: 'Transição (cortina)', group: 'Efeitos', color: SAND, editable: true },
  { id: 'end', label: 'Fim do jogo', group: 'Fim', color: SAND, editable: true },
];

export const kindOf = (t: CommandType) => COMMAND_KINDS.find((k) => k.id === t)!;

/** Comando novo com valores iniciais sensatos (usa o primeiro personagem/expressão que existir). */
export function newCommand(p: Project, t: CommandType): Command {
  const id = uid('k_');
  const ch = p.characters[0];
  switch (t) {
    case 'say': return { id, t, who: null, text: { [p.defaultLanguage]: '' } };
    case 'bg': return { id, t, asset: null, transition: 'cut', duration: 0.5 };
    case 'show': return { id, t, char: ch?.id ?? '', expression: ch?.sprites[0]?.expression ?? '', x: 50, y: 0, scale: 1 };
    case 'hide': return { id, t, char: ch?.id ?? '' };
    case 'expr': return { id, t, char: ch?.id ?? '', expression: ch?.sprites[0]?.expression ?? '' };
    case 'music':
    case 'ambient': return { id, t, action: 'play', asset: null, fade: 1 };
    case 'sfx': return { id, t, asset: null };
    case 'choice': return { id, t, options: [{ text: { [p.defaultLanguage]: '' }, goto: '' }] };
    case 'set': return { id, t, assign: defaultAssign(p.variables[0]) };
    case 'if': return { id, t, cond: { all: p.variables[0] ? [defaultRule(p.variables[0])] : [] }, then: '', else: null };
    case 'goto': return { id, t, scene: '' };
    case 'fx': return { id, t, effect: 'shake', duration: 0.5 };
    case 'curtain': return { id, t, kind: 'fade', duration: 1 };
    case 'end': return { id, t };
  }
}

function withCommands(p: Project, sceneId: string, fn: (list: Command[]) => Command[] | null): Project {
  const s = p.scenes.find((x) => x.id === sceneId);
  if (!s) return p;
  const next = fn(s.commands);
  if (!next) return p;
  return { ...p, scenes: p.scenes.map((x) => (x.id === sceneId ? { ...x, commands: next } : x)) };
}

/** Acrescenta um comando novo no fim da cena. */
export function addCommand(p: Project, sceneId: string, t: CommandType): { project: Project; id: string } {
  const cmd = newCommand(p, t);
  return { project: withCommands(p, sceneId, (l) => [...l, cmd]), id: cmd.id };
}

/** Troca campos de um comando (o tipo não muda). */
export function updateCommand(p: Project, sceneId: string, cmdId: string, patch: Record<string, unknown>): Project {
  return withCommands(p, sceneId, (l) =>
    l.some((c) => c.id === cmdId) ? l.map((c) => (c.id === cmdId ? ({ ...c, ...patch, t: c.t, id: c.id } as Command) : c)) : null);
}

export function moveCommand(p: Project, sceneId: string, cmdId: string, dir: -1 | 1): Project {
  return withCommands(p, sceneId, (l) => {
    const i = l.findIndex((c) => c.id === cmdId);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= l.length) return null;
    const next = [...l];
    [next[i], next[j]] = [next[j]!, next[i]!];
    return next;
  });
}

/** Cópia logo abaixo do original, com id novo (opções de escolha são copiadas por valor). */
export function duplicateCommand(p: Project, sceneId: string, cmdId: string): { project: Project; id: string } {
  let id = '';
  const project = withCommands(p, sceneId, (l) => {
    const i = l.findIndex((c) => c.id === cmdId);
    if (i < 0) return null;
    const copy = { ...structuredClone(l[i]!), id: uid('k_') } as Command;
    id = copy.id;
    return [...l.slice(0, i + 1), copy, ...l.slice(i + 1)];
  });
  return { project, id };
}

export function deleteCommand(p: Project, sceneId: string, cmdId: string): Project {
  return withCommands(p, sceneId, (l) => (l.some((c) => c.id === cmdId) ? l.filter((c) => c.id !== cmdId) : null));
}

/** O que falta escolher neste comando (null = completo). */
export function commandProblem(p: Project, c: Command): string | null {
  const hasChar = (id: string) => p.characters.some((x) => x.id === id);
  const hasAsset = (id: string | null) => !!id && p.assets.some((a) => a.id === id);
  switch (c.t) {
    case 'say': return c.who === '' ? 'Escolha quem fala.' : c.who !== null && !hasChar(c.who) ? 'Esse personagem não existe mais. Escolha quem fala.' : null;
    case 'show':
    case 'expr': {
      if (!hasChar(c.char)) return 'Escolha o personagem.';
      return p.characters.find((x) => x.id === c.char)!.sprites.some((s) => s.expression === c.expression) ? null : 'Escolha a expressão.';
    }
    case 'hide': return hasChar(c.char) ? null : 'Escolha o personagem.';
    case 'bg': return hasAsset(c.asset) ? null : 'Escolha a imagem do fundo.';
    case 'music':
    case 'ambient': return c.action === 'play' && !hasAsset(c.asset) ? 'Escolha o arquivo de áudio.' : null;
    case 'sfx': return hasAsset(c.asset) ? null : 'Escolha o arquivo de áudio.';
    case 'goto': return p.scenes.some((s) => s.id === c.scene) ? null : 'Escolha a cena de destino.';
    case 'set': return p.variables.some((v) => v.id === c.assign.var) ? null : 'Escolha a variável.';
    case 'if':
      if (ruleCount(c.cond) === 0 || !condVarsExist(p, c.cond)) return 'A condição precisa de ao menos uma regra com variável.';
      if (!p.scenes.some((s) => s.id === c.then)) return 'Escolha a cena do “se”.';
      return c.else !== null && !p.scenes.some((s) => s.id === c.else) ? 'Escolha a cena do “senão” (ou tire o senão).' : null;
    case 'choice': {
      const i = c.options.findIndex((o) => !Object.values(o.text).some((t) => t.trim()));
      if (i >= 0) return `A opção ${i + 1} está sem texto.`;
      const j = c.options.findIndex((o) => !p.scenes.some((s) => s.id === o.goto));
      if (j >= 0) return `Escolha o destino da opção ${j + 1}.`;
      const k = c.options.findIndex((o) => o.if && (ruleCount(o.if) === 0 || !condVarsExist(p, o.if)));
      return k >= 0 ? `A condição da opção ${k + 1} precisa de ao menos uma regra com variável.` : null;
    }
    default: return null;
  }
}

/** Quantos comandos da cena ainda têm algo a escolher. */
export function sceneProblemCount(p: Project, sceneId: string): number {
  return p.scenes.find((s) => s.id === sceneId)?.commands.filter((c) => commandProblem(p, c)).length ?? 0;
}

const cut = (t: string, n = 60) => (t.length > n ? t.slice(0, n - 1) + '…' : t);

/** Resumo de uma linha do comando (mostrado quando o card está recolhido). */
export function commandSummary(p: Project, c: Command): string {
  const asset = (id: string | null) => p.assets.find((a) => a.id === id)?.name ?? 'sem arquivo';
  const char = (id: string) => p.characters.find((x) => x.id === id)?.name ?? 'sem personagem';
  const scene = (id: string | null) => p.scenes.find((s) => s.id === id)?.name || 'sem destino';
  switch (c.t) {
    case 'say': {
      const who = c.who === null ? 'Narrador' : char(c.who);
      return cut(`${who}: ${c.text[p.defaultLanguage] ?? Object.values(c.text)[0] ?? ''}`);
    }
    case 'bg': return `Fundo: ${asset(c.asset)}`;
    case 'show': return `${char(c.char)} (${c.expression || 'sem expressão'}) em ${c.x}%`;
    case 'hide': return `${char(c.char)} sai do palco`;
    case 'expr': return `${char(c.char)} → ${c.expression || 'sem expressão'}`;
    case 'music': return c.action === 'play' ? `Tocar ${asset(c.asset)}` : 'Parar música';
    case 'ambient': return c.action === 'play' ? `Tocar ${asset(c.asset)}` : 'Parar som ambiente';
    case 'sfx': return asset(c.asset);
    case 'choice': return cut(c.options.map((o) => Object.values(o.text)[0] || '…').join(' · '));
    case 'set': return describeAssign(p, c.assign);
    case 'if': return cut(`${describeCond(p, c.cond)} → ${scene(c.then)}`);
    case 'goto': return `→ ${scene(c.scene)}`;
    case 'fx': return `${c.effect} ${c.duration}s`;
    case 'curtain': return `${c.kind} ${c.duration}s`;
    case 'end': return 'O jogo termina aqui';
  }
}
