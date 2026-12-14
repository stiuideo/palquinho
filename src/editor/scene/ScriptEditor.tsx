import { useCallback, useEffect, useRef, useState } from 'react';
import { parseScript, reuseIds, type ScriptProblem } from '../../shared/script/parse';
import { sceneToScript } from '../../shared/script/serialize';
import type { Scene } from '../../shared/types';
import { editor } from '../store';
import { ScriptHelp } from './ScriptHelp';
import { drafts, setActiveScript, type FlushResult } from './scriptSession';

const lineAt = (t: string, pos: number) => t.slice(0, pos).split('\n').length;

/**
 * A cena inteira como texto. O texto é lido quando o cursor muda de linha, ao sair do campo,
 * ao trocar de modo/cena e ao salvar. Com erro, nada é aplicado e o texto fica guardado.
 */
export function ScriptEditor({ scene }: { scene: Scene }) {
  const [text, setText] = useState(() => {
    const p = editor.get().project!;
    const d = drafts.get(scene.id);
    return d !== undefined ? d : sceneToScript(p, scene.id);
  });
  const [errors, setErrors] = useState<ScriptProblem[]>([]);
  const [line, setLine] = useState(1);
  const [focused, setFocused] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const textRef = useRef(text);
  textRef.current = text;

  const apply = useCallback((force = false, cursorLine?: number): FlushResult => {
    const p = editor.get().project;
    const sc = p?.scenes.find((s) => s.id === scene.id);
    if (!p || !sc) return { ok: true, errors: [] };
    const r = parseScript(p, textRef.current);
    setErrors(r.errors);
    if (r.errors.length && !force) {
      drafts.set(scene.id, textRef.current);
      return { ok: false, errors: r.errors };
    }
    drafts.delete(scene.id);
    const next = reuseIds(sc.commands, r.commands);
    if (JSON.stringify(next) !== JSON.stringify(sc.commands)) {
      editor.edit((q) => ({ ...q, scenes: q.scenes.map((s) => (s.id === scene.id ? { ...s, commands: next } : s)) }));
    }
    if (cursorLine !== undefined) {
      // A prévia do palco acompanha a linha do cursor.
      let idx = -1;
      r.lines.forEach((l, i) => { if (l <= cursorLine) idx = i; });
      editor.setPreviewAt(idx === next.length - 1 ? null : idx);
    }
    if (force) setText(sceneToScript(editor.get().project!, scene.id));
    return { ok: true, errors: [] };
  }, [scene.id]);

  useEffect(() => {
    setActiveScript(apply);
    return () => {
      apply();
      setActiveScript(null);
    };
  }, [apply]);

  const track = () => {
    const el = area.current;
    if (!el) return;
    const l = lineAt(el.value, el.selectionStart);
    if (l !== line) {
      setLine(l);
      apply(false, l);
    }
  };
  const goTo = (l: number) => {
    const el = area.current;
    if (!el) return;
    const pos = el.value.split('\n').slice(0, l - 1).reduce((n, s) => n + s.length + 1, 0);
    el.focus();
    el.setSelectionRange(pos, pos);
    setLine(l);
  };

  const shown = focused ? errors.filter((e) => e.line !== line) : errors;
  const rows = Math.max(8, Math.min(28, text.split('\n').length + 2));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <textarea ref={area} className="in script" aria-label="Roteiro da cena" spellCheck={false} rows={rows} value={text}
        placeholder={'Ana: Oi! Você chegou.\n[fundo Sala de aula]\n? Ajudar -> Outra cena'}
        onChange={(e) => setText(e.target.value)}
        onKeyUp={track} onClick={track} onSelect={track}
        onFocus={() => setFocused(true)}
        onBlur={() => { setFocused(false); apply(); }} />
      {shown.length > 0 && (
        <div className="script-errors" role="list" aria-label="Erros do roteiro">
          {shown.map((e, i) => (
            <button key={i} role="listitem" className="script-error" onMouseDown={(ev) => ev.preventDefault()} onClick={() => goTo(e.line)}>
              <b>Linha {e.line}:</b> {e.message}
            </button>
          ))}
          <span className="hint" style={{ fontSize: 12 }}>Enquanto houver erro, o roteiro não muda os blocos.</span>
        </div>
      )}
      <ScriptHelp />
    </div>
  );
}
