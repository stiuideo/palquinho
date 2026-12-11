import { editor, useEditor, type Tab } from './store';

const TABS: { id: Tab; label: string; color: string }[] = [
  { id: 'mapa', label: 'Mapa', color: 'var(--mostarda)' },
  { id: 'elenco', label: 'Elenco', color: 'var(--salvia)' },
  { id: 'variaveis', label: 'Variáveis', color: 'var(--coral)' },
];

export function SideNav() {
  const tab = useEditor((s) => s.tab);
  return (
    <nav className="sidenav" aria-label="Seções">
      {TABS.map((t) => (
        <button key={t.id} className={'tab' + (t.id === tab ? ' tab-on' : '')} aria-current={t.id === tab ? 'page' : undefined}
          onClick={() => editor.setTab(t.id)}>
          <span className="tab-icon" style={{ background: t.color }} />
          {t.label}
        </button>
      ))}
    </nav>
  );
}
