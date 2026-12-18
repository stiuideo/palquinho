// Acesso a arquivos com cerca: a janela só mexe em pastas que a pessoa escolheu no Windows
// (ou que ela já tinha escolhido antes, para os projetos recentes).

import { promises as fs } from 'node:fs';
import path from 'node:path';

export class Granted {
  private roots = new Set<string>();
  private files = new Map<string, string>(); // "Salvar como": id → caminho do arquivo escolhido
  constructor(private storeFile: string) {}

  async load() {
    try {
      const list = JSON.parse(await fs.readFile(this.storeFile, 'utf8')) as string[];
      for (const p of list.slice(-50)) this.roots.add(path.resolve(p));
    } catch { /* primeira vez */ }
  }
  private async persist() {
    await fs.mkdir(path.dirname(this.storeFile), { recursive: true });
    await fs.writeFile(this.storeFile, JSON.stringify([...this.roots].slice(-50)));
  }
  async allow(root: string) {
    this.roots.delete(path.resolve(root));
    this.roots.add(path.resolve(root));
    await this.persist();
  }
  isAllowed(root: string) {
    return this.roots.has(path.resolve(root));
  }
  allowFile(file: string) {
    const id = Math.random().toString(36).slice(2) + Date.now().toString(36);
    this.files.set(id, file);
    return id;
  }
  takeFile(id: string) {
    const f = this.files.get(id);
    this.files.delete(id);
    if (!f) throw new Error('Arquivo não autorizado.');
    return f;
  }

  /** Caminho dentro de uma pasta autorizada. Recusa "..", barras e nomes estranhos. */
  resolve(root: string, parts: unknown): string {
    if (typeof root !== 'string' || !this.isAllowed(root)) throw new Error('Pasta não autorizada.');
    if (!Array.isArray(parts) || parts.length > 8) throw new Error('Caminho inválido.');
    for (const p of parts) {
      if (typeof p !== 'string' || p === '' || p === '.' || p === '..' || /[\\/:*?"<>|\0]/.test(p)) throw new Error('Nome de arquivo inválido.');
    }
    const base = path.resolve(root);
    const full = path.resolve(base, ...(parts as string[]));
    if (full !== base && !full.startsWith(base + path.sep)) throw new Error('Caminho fora da pasta.');
    return full;
  }
}
