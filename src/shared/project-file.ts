// Lê e grava o project.json.
// - parseProject: confere o arquivo, preenche o que faltar e atualiza versões antigas.
//   Se algo estiver errado, lança ProjectFileError com uma mensagem clara (e onde está o erro).
// - serializeProject: gera o JSON sempre na mesma ordem, legível e bom para o Git.

import { PROJECT_VERSION, type Project } from './types';
import { readProject } from './project-read';

export class ProjectFileError extends Error {
  override name = 'ProjectFileError';
}

/** Migrações: MIGRATIONS[n] transforma um arquivo da versão n na versão n + 1. */
const MIGRATIONS: Record<number, (raw: Record<string, unknown>) => Record<string, unknown>> = {};

export function parseProject(text: string): Project {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ProjectFileError('O project.json está corrompido (não é um JSON válido).');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw) || (raw as { format?: unknown }).format !== 'palquinho') {
    throw new ProjectFileError('Este arquivo não é um projeto do Palquinho.');
  }
  let obj = raw as Record<string, unknown>;
  const version = obj.version;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new ProjectFileError('O project.json não tem um número de versão válido.');
  }
  if (version > PROJECT_VERSION) {
    throw new ProjectFileError(
      `Este projeto foi salvo por uma versão mais nova do Palquinho (formato ${version}). Atualize o Palquinho para abri-lo.`,
    );
  }
  for (let v = version; v < PROJECT_VERSION; v++) {
    const step = MIGRATIONS[v];
    if (!step) throw new ProjectFileError(`Não sei atualizar projetos do formato ${v}.`);
    obj = { ...step(obj), version: v + 1 };
  }
  return readProject(obj, (path, msg) => new ProjectFileError(`${path}: ${msg}`));
}

export function serializeProject(p: Project): string {
  // readProject monta cada objeto sempre com as chaves na mesma ordem.
  const clean = readProject(p as unknown as Record<string, unknown>, (path, msg) => new Error(`${path}: ${msg}`));
  return JSON.stringify(clean, null, 2) + '\n';
}
