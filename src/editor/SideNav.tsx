/** Abas laterais. Na fatia 2 só existe o Mapa; Elenco e Variáveis chegam nas fatias delas. */
const TABS = [{ id: 'mapa', label: 'Mapa', color: 'var(--mostarda)' }];

export function SideNav() {
  return (
    <nav className="sidenav" aria-label="Seções">
      {TABS.map((t) => (
        <button key={t.id} className="tab tab-on" aria-current="page">
          <span className="tab-icon" style={{ background: t.color }} />
          {t.label}
        </button>
      ))}
    </nav>
  );
}
