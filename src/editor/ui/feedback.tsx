// Janelas de confirmação e avisos curtos.
//   const r = await ask({ title, message, buttons: [...] })  → valor do botão, ou null se cancelar
//   notify('Cena excluída.')                                 → aviso que some sozinho

import { useEffect, useRef, useSyncExternalStore } from 'react';

export interface AskButton<T extends string> {
  label: string;
  value: T;
  color?: string;
}
interface Dialog {
  title: string;
  message: string;
  buttons: AskButton<string>[];
  resolve: (v: string | null) => void;
}
interface Toast {
  id: number;
  text: string;
  error: boolean;
}

let dialog: Dialog | null = null;
let toasts: Toast[] = [];
let nextToast = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

export function ask<T extends string>(opts: { title: string; message: string; buttons: AskButton<T>[] }): Promise<T | null> {
  dialog?.resolve(null);
  return new Promise((resolve) => {
    dialog = { ...opts, resolve: (v) => { dialog = null; emit(); resolve(v as T | null); } };
    emit();
  });
}

export function notify(text: string, error = false) {
  const t = { id: nextToast++, text, error };
  toasts = [...toasts, t];
  emit();
  setTimeout(() => { toasts = toasts.filter((x) => x !== t); emit(); }, error ? 7000 : 2600);
}

export function FeedbackHost() {
  const d = useSyncExternalStore(subscribe, () => dialog);
  const ts = useSyncExternalStore(subscribe, () => toasts);
  const firstBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!d) return;
    firstBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && d.resolve(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [d]);

  return (
    <>
      {d && (
        <div className="modal-back" onMouseDown={() => d.resolve(null)}>
          <div className="pc modal" role="alertdialog" aria-label={d.title} onMouseDown={(e) => e.stopPropagation()}>
            <b className="title">{d.title}</b>
            <p style={{ margin: 0 }}>{d.message}</p>
            <div className="modal-btns">
              {d.buttons.map((b, i) => (
                <button key={b.value} ref={i === 0 ? firstBtn : undefined} className="b"
                  style={{ ['--bg' as string]: b.color ?? 'var(--marfim)' }} onClick={() => d.resolve(b.value)}>
                  {b.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      <div className="toasts">
        {ts.map((t) => (
          <div key={t.id} className={`toast ${t.error ? 'toast-error' : ''}`} role={t.error ? 'alert' : 'status'}>{t.text}</div>
        ))}
      </div>
    </>
  );
}
