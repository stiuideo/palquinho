// Liga o editor de roteiro aberto ao resto do editor (salvar, trocar de modo, fechar a aba).

import type { ScriptProblem } from '../../shared/script/parse';

export interface FlushResult { ok: boolean; errors: ScriptProblem[] }
type Flusher = (force?: boolean) => FlushResult;

let active: Flusher | null = null;
/** Textos de roteiro com erro, ainda não aplicados (por id de cena). */
export const drafts = new Map<string, string>();

export function setActiveScript(f: Flusher | null) {
  active = f;
}
/** Aplica o roteiro aberto. force = aplica as linhas boas e descarta as com erro. */
export const flushScript = (force = false): FlushResult => active?.(force) ?? { ok: true, errors: [] };
export const errorLines = (errors: ScriptProblem[]) => [...new Set(errors.map((e) => e.line))].join(', ');
