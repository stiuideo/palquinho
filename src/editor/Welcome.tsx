import { folderSupported } from './folder';
import { newProject, openProject } from './actions';

/** Tela inicial, sem projeto aberto. (Projetos recentes chegam na fatia do menu Arquivo.) */
export function Welcome() {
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
    </div>
  );
}
