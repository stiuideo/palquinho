import { useEffect, useState } from 'react';

/**
 * Campo de nome que só grava quando o nome é válido: enquanto digita mostra o problema,
 * e ao sair com nome inválido volta para o último nome bom.
 */
export function NameInput({ id, label, value, validate, onCommit }: {
  id: string;
  label: string;
  value: string;
  validate: (name: string) => string | null;
  onCommit: (name: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const problem = draft === value ? null : validate(draft);
  return (
    <div>
      <label className="lab" htmlFor={id}>{label}</label>
      <input id={id} className="in" value={draft} aria-invalid={!!problem}
        onChange={(e) => {
          setDraft(e.target.value);
          if (!validate(e.target.value)) onCommit(e.target.value);
        }}
        onBlur={() => setDraft(value)} />
      {problem && <div className="field-error" role="alert">{problem}</div>}
    </div>
  );
}
