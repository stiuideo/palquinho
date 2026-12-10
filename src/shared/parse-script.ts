// Modo roteiro: transforma texto digitado em comandos.
//
//   Ana: Você chegou!            fala da personagem Ana
//   Ana (sorrindo): Oi           troca a expressão e depois fala
//   Uma brisa passa.             narrador (linha sem "Nome:")
//   [fundo Portão]               [música Tema]  [parar música]  [som Porta]
//   [ambiente Chuva]  [parar ambiente]  [mostrar Ana, sorrindo]  [esconder Ana]
//   [tremer] [flash] [escurecer] [clarear] [transição] [ir Cena 2] [fim]
//   ? Ajudar com os cartazes -> Ajudar      (linhas "?" seguidas formam uma escolha)

import type { Asset, ChoiceOption, Command, Project } from './types';
import { norm, uid } from './util';

export interface ParseResult {
  commands: Command[];
  warnings: string[];
}

export function parseScript(text: string, project: Project): ParseResult {
  const commands: Command[] = [];
  const warnings: string[] = [];
  const lang = project.defaultLanguage;
  const l10n = (s: string) => ({ [lang]: s });

  const findChar = (name: string) => project.characters.find((c) => norm(c.name) === norm(name));
  const findScene = (name: string) => project.scenes.find((s) => norm(s.name) === norm(name));
  const findAsset = (name: string, kind: Asset['kind']) => {
    const n = norm(name);
    const pool = project.assets.filter((a) => a.kind === kind);
    return pool.find((a) => norm(a.name) === n) ?? pool.find((a) => norm(a.name).startsWith(n));
  };

  let pendingChoice: ChoiceOption[] | null = null;
  const flushChoice = () => {
    if (pendingChoice && pendingChoice.length) commands.push({ id: uid('c_'), t: 'choice', options: pendingChoice });
    pendingChoice = null;
  };

  const lines = text.split(/\r?\n/);
  lines.forEach((raw, i) => {
    const line = raw.trim();
    const where = `Linha ${i + 1}`;
    if (!line) return;

    // Escolha: "? texto -> cena"
    if (line.startsWith('?')) {
      const m = line.slice(1).match(/^(.*?)\s*(?:->|=>)\s*(.+)$/);
      if (!m) {
        warnings.push(`${where}: escolha precisa de "? texto -> cena".`);
        return;
      }
      const scene = findScene(m[2]);
      if (!scene) warnings.push(`${where}: cena "${m[2]}" não existe (a opção foi criada sem destino).`);
      (pendingChoice ??= []).push({ text: l10n(m[1].trim()), goto: scene?.id ?? '' });
      return;
    }
    flushChoice();

    // Comandos entre colchetes
    const br = line.match(/^\[(.+)\]$/);
    if (br) {
      const inner = br[1].trim();
      const n = norm(inner);
      const [verbRaw, ...rest] = inner.split(/\s+/);
      const verb = norm(verbRaw);
      const arg = rest.join(' ').trim();
      const id = uid('c_');
      const needAsset = (kind: Asset['kind']) => {
        const a = findAsset(arg, kind);
        if (!a) warnings.push(`${where}: ${kind === 'image' ? 'imagem' : 'áudio'} "${arg}" não encontrado na mídia.`);
        return a;
      };
      if (n === 'parar musica') commands.push({ id, t: 'music', action: 'stop', fade: 1 });
      else if (n === 'parar ambiente') commands.push({ id, t: 'ambient', action: 'stop', fade: 1 });
      else if (verb === 'fundo') {
        const a = needAsset('image');
        commands.push({ id, t: 'bg', asset: a?.id ?? null, transition: 'cut', duration: 0.6 });
      } else if (verb === 'musica' || verb === 'ambiente') {
        const a = needAsset('audio');
        commands.push({ id, t: verb === 'musica' ? 'music' : 'ambient', action: 'play', asset: a?.id, fade: 1 });
      } else if (verb === 'som') {
        const a = needAsset('audio');
        if (a) commands.push({ id, t: 'sfx', asset: a.id });
      } else if (verb === 'ir') {
        const s = findScene(arg);
        if (s) commands.push({ id, t: 'goto', scene: s.id });
        else warnings.push(`${where}: cena "${arg}" não existe.`);
      } else if (verb === 'fim') commands.push({ id, t: 'end' });
      else if (verb === 'tremer') commands.push({ id, t: 'fx', effect: 'shake', duration: 0.5 });
      else if (verb === 'flash') commands.push({ id, t: 'fx', effect: 'flash', duration: 0.3 });
      else if (verb === 'escurecer') commands.push({ id, t: 'fx', effect: 'fade-out', duration: 1 });
      else if (verb === 'clarear') commands.push({ id, t: 'fx', effect: 'fade-in', duration: 1 });
      else if (verb === 'transicao') commands.push({ id, t: 'curtain', kind: 'fade', duration: 1.2 });
      else if (verb === 'mostrar' || verb === 'esconder') {
        const [name, expr] = arg.split(',').map((s) => s.trim());
        const ch = findChar(name ?? '');
        if (!ch) warnings.push(`${where}: personagem "${name}" não existe.`);
        else if (verb === 'esconder') commands.push({ id, t: 'hide', char: ch.id });
        else
          commands.push({
            id, t: 'show', char: ch.id, expression: expr || ch.sprites[0]?.expression || 'normal', x: 50, y: 0, scale: 1,
          });
      } else warnings.push(`${where}: comando [${inner}] não reconhecido.`);
      return;
    }

    // Fala: "Nome: texto" ou "Nome (expressão): texto"
    const sp = line.match(/^([^:[\]()]{1,40}?)\s*(?:\(([^)]*)\))?\s*:\s*(.+)$/);
    if (sp) {
      const [, name, expr, said] = sp;
      const ch = findChar(name);
      if (ch) {
        if (expr?.trim()) commands.push({ id: uid('c_'), t: 'expr', char: ch.id, expression: expr.trim() });
        commands.push({ id: uid('c_'), t: 'say', who: ch.id, text: l10n(said.trim()) });
        return;
      }
      if (norm(name) === 'narrador') {
        commands.push({ id: uid('c_'), t: 'say', who: null, text: l10n(said.trim()) });
        return;
      }
      if (/^\p{Lu}\p{L}*$/u.test(name.trim()))
        warnings.push(`${where}: "${name.trim()}" não é um personagem cadastrado; a linha virou narração.`);
    }
    commands.push({ id: uid('c_'), t: 'say', who: null, text: l10n(line) });
  });
  flushChoice();
  return { commands, warnings };
}
