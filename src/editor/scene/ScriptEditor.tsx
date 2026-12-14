import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { completeAt } from '../../shared/script/complete';
import { parseScript, reuseIds, type ScriptProblem } from '../../shared/script/parse';
import { sceneToScript } from '../../shared/script/serialize';
import type { Scene } from '../../shared/types';
import { editor, useEditor } from '../store';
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

  // Sugestões do Tab
  const project = useEditor((s) => s.project)!;
  const [cursor, setCursor] = useState(0);
  const [sel, setSel] = useState(0);
  const [explicit, setExplicit] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const pendingCursor = useRef<number | null>(null);
  const comp = useMemo(() => completeAt(project, text, cursor), [project, text, cursor]);
  const fragLen = comp ? comp.to - comp.from : 0;
  const showing = focused && !!comp && !dismissed && (comp.expecting || fragLen > 0 || explicit);
  const compKey = comp ? comp.items.map((i) => i.insert).join('|') : '';
  useEffect(() => setSel(0), [compKey]);
  useLayoutEffect(() => {
    if (pendingCursor.current !== null && area.current) {
      area.current.setSelectionRange(pendingCursor.current, pendingCursor.current);
      setCursor(pendingCursor.current);
      pendingCursor.current = null;
    }
  }, [text]);
  const accept = (i: number) => {
    if (!comp) return;
    const item = comp.items[i];
    if (!item) return;
    const t = textRef.current;
    pendingCursor.current = comp.from + item.insert.length;
    setText(t.slice(0, comp.from) + item.insert + t.slice(comp.to));
    setExplicit(false);
    setDismissed(false);
    area.current?.focus();
  };
  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
      // Tab nunca tira o cursor do campo (Shift+Tab sai); sem nada para completar, não faz nada.
      e.preventDefault();
      const c = completeAt(editor.get().project!, e.currentTarget.value, e.currentTarget.selectionStart);
      if (!c) return;
      if (showing) accept(sel);
      else { setExplicit(true); setDismissed(false); }
    } else if (showing && e.altKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      const n = comp!.items.length;
      setSel((sel + (e.key === 'ArrowDown' ? 1 : n - 1)) % n);
    } else if (showing && e.key === 'Escape') {
      e.preventDefault();
      e.nativeEvent.stopPropagation(); // não sai do modo foco
      setDismissed(true);
    }
  };

  const [session] = useState(() => editor.get().session);
  const apply = useCallback((force = false, cursorLine?: number): FlushResult => {
    if (editor.get().session !== session) return { ok: true, errors: [] }; // outro projeto foi aberto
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
  }, [scene.id, session]);

  // Desfazer/refazer: o texto passa a mostrar a cena como ela ficou.
  const historyRev = useEditor((s) => s.historyRev);
  const firstRev = useRef(historyRev);
  useEffect(() => {
    if (historyRev === firstRev.current) return;
    drafts.delete(scene.id);
    setErrors([]);
    setText(sceneToScript(editor.get().project!, scene.id));
  }, [historyRev, scene.id]);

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
    setCursor(el.selectionStart);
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
      <textarea ref={area} className="in script" data-native-undo aria-label="Roteiro da cena" spellCheck={false} rows={rows} value={text}
        placeholder={'Ana: Oi! Você chegou.\n[fundo Sala de aula]\n? Ajudar -> Outra cena'}
        onChange={(e) => { setText(e.target.value); setCursor(e.target.selectionStart); setDismissed(false); setExplicit(false); }}
        onKeyDown={onKeyDown}
        onKeyUp={track} onClick={track} onSelect={track}
        onFocus={() => setFocused(true)}
        onBlur={() => { setFocused(false); apply(); }} />
      {showing && comp && (
        <div className="script-suggest" role="listbox" aria-label="Sugestões do roteiro">
          {comp.items.map((it, i) => (
            <button key={it.insert} role="option" aria-selected={i === sel} className="script-sug" data-selected={i === sel}
              onMouseDown={(ev) => ev.preventDefault()} onClick={() => accept(i)}>{it.label}</button>
          ))}
          <span className="hint" style={{ fontSize: 12 }}>Tab completa · Alt+↑↓ escolhe · Esc fecha</span>
        </div>
      )}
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
