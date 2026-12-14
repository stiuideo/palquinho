// Peças de texto do roteiro: aspas, divisão de segmentos, números e nomes de referência.

/** Tira acentos e deixa minúsculo (palavras-chave aceitam "musica" ou "música"). */
export const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const SPECIAL = /[|";[\],()]|->/;

/** Escreve um nome/texto entre aspas só quando precisa. */
export function quote(s: string, force = false): string {
  if (!force && s && s === s.trim() && !SPECIAL.test(s) && !/^[#?~:]/.test(s)) return s;
  return '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
}

/** Lê um token que pode estar entre aspas. */
export function unquote(raw: string): string {
  const t = raw.trim();
  if (t.length >= 2 && t.startsWith('"') && t.endsWith('"')) return t.slice(1, -1).replace(/\\(["\\])/g, '$1');
  return t;
}

/** Divide por um separador fora de aspas. */
export function splitTop(s: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    if (inQ && ch === '\\' && i + 1 < s.length) { cur += ch + s[++i]; continue; }
    if (ch === '"') inQ = !inQ;
    if (!inQ && s.startsWith(sep, i)) { out.push(cur); cur = ''; i += sep.length - 1; continue; }
    cur += ch;
  }
  out.push(cur);
  return out;
}

/** Divide na última ocorrência do separador fora de aspas: [antes, depois] ou null. */
export function splitLast(s: string, sep: string): [string, string] | null {
  const parts = splitTop(s, sep);
  if (parts.length < 2) return null;
  return [parts.slice(0, -1).join(sep), parts.at(-1)!];
}

/** Número com vírgula decimal (0,5). */
export const num = (n: number) => String(n).replace('.', ',');
/** Lê "0,5", "0.5" ou "2s". */
export function readNum(raw: string): number | null {
  const t = raw.trim().replace(/s$/i, '').replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
}

/** Texto de fala/narração: quebra de linha vira \n. */
export const escText = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n');
export const unescText = (s: string) => s.replace(/\\(n|\\)/g, (_, c: string) => (c === 'n' ? '\n' : '\\'));

interface Named { id: string; name: string }

/** Nome usado no roteiro para uma referência: "?" se falta, "#id" se o nome é ambíguo. */
export function refName(list: Named[], id: string | null): string {
  const it = id ? list.find((x) => x.id === id) : undefined;
  if (!it) return '?';
  const same = list.filter((x) => fold(x.name.trim()) === fold(it.name.trim())).length;
  return same > 1 || !it.name.trim() ? '#' + it.id : quote(it.name);
}

/** Resolve um nome do roteiro: id, '' (pendente, "?") ou mensagem de erro. */
export function resolveRef(list: Named[], raw: string, what: string): { id: string } | { error: string } {
  const t = raw.trim();
  if (t === '?') return { id: '' };
  if (t.startsWith('#') && list.some((x) => x.id === t.slice(1))) return { id: t.slice(1) };
  const name = unquote(t);
  if (!name) return { error: `Falta o nome ${what}.` };
  const hits = list.filter((x) => fold(x.name.trim()) === fold(name));
  if (hits.length === 1) return { id: hits[0]!.id };
  if (hits.length > 1) return { error: `Há mais de um(a) ${what.replace(/^d[aoe] /, '')} chamado(a) “${name}”.` };
  return { error: `Não existe ${what.replace(/^d[aoe] /, '')} “${name}”. Use ? para deixar a escolher.` };
}

/** "Ana (sorrindo): texto" → partes; null se a linha não tem ":". */
export function splitSpeaker(line: string): { name: string; expr?: string; rest: string } | null {
  const m = /^([^:()]*?)\s*(?:\(([^()]*)\))?\s*:(.*)$/s.exec(line);
  if (!m) return null;
  return { name: m[1]!.trim(), ...(m[2] !== undefined ? { expr: m[2].trim() } : {}), rest: m[3]!.replace(/^ /, '') };
}
