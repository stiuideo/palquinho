import { useEffect, useState } from 'react';
import { sceneProblemCount } from '../../shared/commands';
import { describeError } from '../folder';
import { drafts, errorLines, flushScript } from '../scene/scriptSession';
import { editor, useEditor } from '../store';
import { ask, notify } from '../ui/feedback';
import { estimateSizes, exportToFile, exportToFolder, formatSize } from './exportGame';

type Kind = 'folder' | 'single' | 'zip';

/** Janela de exportar: escolhe o formato e grava o jogo. */
export function ExportDialog({ onClose }: { onClose: () => void }) {
  const project = useEditor((s) => s.project)!;
  const folder = useEditor((s) => s.folder)!;
  const [kind, setKind] = useState<Kind>('zip');
  const [sizes, setSizes] = useState<{ folder: number; single: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const problems = project.scenes.reduce((n, s) => n + sceneProblemCount(project, s.id), 0);

  useEffect(() => { void estimateSizes(project, folder).then(setSizes); }, [project, folder]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [busy, onClose]);

  const go = async () => {
    setBusy(true);
    try {
      const p = editor.get().project!;
      const done = kind === 'folder'
        ? await exportToFolder(p, folder, async () => (await ask({
          title: 'A pasta não está vazia',
          message: 'Arquivos com o mesmo nome serão substituídos (por exemplo, um jogo exportado antes). Continuar?',
          buttons: [{ label: 'Cancelar', value: 'no' }, { label: 'Substituir', value: 'yes', color: 'var(--mostarda)' }],
        })) === 'yes')
        : await exportToFile(kind, p, folder);
      if (done) {
        notify(kind === 'folder' ? `Jogo exportado na pasta "${done}". Abra o index.html para jogar.` : `Jogo exportado em "${done}".`);
        onClose();
      }
    } catch (e) {
      notify(describeError(e), true);
    } finally {
      setBusy(false);
    }
  };

  const option = (k: Kind, title: string, text: string, size?: number) => (
    <button type="button" className="export-opt" aria-pressed={kind === k} onClick={() => setKind(k)}>
      <b>{title}</b>
      <span>{text}</span>
      <span className="hint">{size === undefined ? 'calculando o tamanho…' : `≈ ${formatSize(size)}`}</span>
    </button>
  );

  return (
    <div className="modal-back" onMouseDown={() => !busy && onClose()}>
      <div className="pc modal" role="dialog" aria-modal="true" aria-label="Exportar jogo" style={{ width: 640 }} onMouseDown={(e) => e.stopPropagation()}>
        <b className="title">Exportar jogo</b>
        <div className="export-opts">
          {option('zip', '.zip', 'A pasta do jogo compactada. Pronto para enviar ao itch.io.', sizes?.folder)}
          {option('folder', 'Pasta', 'index.html com a mídia ao lado. Bom para testar e publicar no seu site.', sizes?.folder)}
          {option('single', 'HTML único', 'Um arquivo só, com tudo dentro. Bom para mandar para alguém.', sizes?.single)}
        </div>
        {problems > 0 && (
          <p className="hint" role="note" style={{ margin: 0 }}>
            O jogo tem {problems} {problems === 1 ? 'pendência' : 'pendências'} (comandos sem destino, personagem ou mídia). Ele funciona mesmo assim: esses comandos são pulados.
          </p>
        )}
        <div className="modal-btns">
          <button className="b" disabled={busy} onClick={onClose}>Cancelar</button>
          <button className="b" disabled={busy} style={{ ['--bg' as string]: 'var(--salvia)' }} onClick={() => void go()}>
            {busy ? 'Exportando…' : kind === 'folder' ? 'Escolher pasta e exportar' : 'Salvar arquivo'}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Antes de abrir a janela: aplica o roteiro aberto. Devolve false se há linhas com erro e a pessoa desistiu. */
export async function prepareExport(): Promise<boolean> {
  const r = flushScript();
  if (r.ok && drafts.size === 0) return true;
  const go = await ask({
    title: 'O roteiro tem erros',
    message: r.ok ? 'Uma cena tem linhas de roteiro com erro que não foram aplicadas.' : `Linha ${errorLines(r.errors)}: essas linhas não vão para o jogo.`,
    buttons: [{ label: 'Voltar e corrigir', value: 'no' }, { label: 'Exportar mesmo assim', value: 'yes', color: 'var(--mostarda)' }],
  });
  return go === 'yes';
}
