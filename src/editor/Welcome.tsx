import { folderSupported } from './folder';
import { newProject, openProject, openRecent } from './actions';
import { forgetRecent, useRecents } from './recents';

const when = (t: number) => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Tela inicial, sem projeto aberto. */
export function Welcome() {
  const recents = useRecents();
  return (
    <div className="welcome">
      <div className="welcome-box">
        <h1>Palquinho</h1>
        <p>Monte o palco, escreva a história e exporte um jogo que roda no navegador.</p>
        <div className="row">
          <button className="b" style={{ ['--bg' as string]: 'var(--mostarda)' }} onClick={newProject}>Novo projeto…</button>
          <button className="b" onClick={openProject}>Abrir projeto…</button>
        </div>
        <p className="hint">
          Novo projeto: crie ou escolha uma <b>pasta vazia</b>; o projeto ganha o nome dela.
        </p>
        {!folderSupported() && (
          <p className="pc warn" role="alert">Este navegador não grava em pastas. Abra no Google Chrome ou no Microsoft Edge.</p>
        )}
      </div>
      {recents.length > 0 && (
        <section className="pc recents" aria-label="Projetos recentes">
          <b className="recents-title">Projetos recentes</b>
          {recents.map((r) => (
            <div key={r.openedAt + r.name} className="recent">
              <button className="recent-open" onClick={() => void openRecent(r)}>
                <b>{r.projectName}</b>
                <span className="hint">pasta “{r.name}” · aberto em {when(r.openedAt)}</span>
              </button>
              <button className="mini" aria-label={`Tirar ${r.projectName} da lista`} title="Tirar da lista (não apaga a pasta)" onClick={() => void forgetRecent(r)}>✕</button>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
