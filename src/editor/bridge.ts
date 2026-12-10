// Ponte entre o editor (React) e o computador. No app Electron, o preload expõe
// window.palquinho. Fora dele (testes no navegador), usa uma versão em memória.

import type { Project } from '../shared/types';
import { createBlankProject, kindOf, uid } from '../shared/util';

export interface MediaImport {
  kind: 'image' | 'audio';
  name: string;
  file: string;
}
export interface Bridge {
  newProject(name: string): Promise<Project | null>;
  openProject(): Promise<Project | null>;
  saveProject(p: Project): Promise<boolean>;
  importMedia(): Promise<MediaImport[]>;
  mediaUrl(file: string): string;
  exportFolder(p: Project): Promise<string | null>;
  exportSingle(p: Project): Promise<string | null>;
  isDesktop: boolean;
}
declare global {
  interface Window {
    palquinho?: Bridge;
  }
}

function memoryBridge(): Bridge {
  const urls = new Map<string, string>();
  return {
    isDesktop: false,
    async newProject(name) {
      return createBlankProject(name);
    },
    async openProject() {
      return null;
    },
    async saveProject() {
      return true;
    },
    importMedia() {
      return new Promise((resolve) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.multiple = true;
        input.accept = '.png,.jpg,.jpeg,.webp,.mp3';
        input.onchange = () => {
          const out: MediaImport[] = [];
          for (const f of Array.from(input.files ?? [])) {
            const kind = kindOf(f.name);
            if (!kind) continue;
            const file = `${uid('m')}-${f.name.toLowerCase().replace(/[^a-z0-9._-]+/g, '-')}`;
            urls.set(file, URL.createObjectURL(f));
            out.push({ kind, name: f.name.replace(/\.[^.]+$/, ''), file });
          }
          resolve(out);
        };
        input.click();
      });
    },
    mediaUrl: (file) => urls.get(file) ?? '',
    async exportFolder() {
      alert('A exportação só funciona no app desktop.');
      return null;
    },
    async exportSingle() {
      alert('A exportação só funciona no app desktop.');
      return null;
    },
  };
}

export const bridge: Bridge = window.palquinho ?? memoryBridge();
