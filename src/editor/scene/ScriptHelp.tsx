import { useState } from 'react';

const ROWS: [string, string][] = [
  ['Narração', 'texto solto'],
  ['Fala', 'Ana: texto · Ana (sorrindo): texto · ?: sem personagem'],
  ['Narração com “:”', ': texto'],
  ['Fundo', '[fundo Sala | dissolver 0,5]'],
  ['Personagens', '[mostrar Ana, sorrindo | x 70 y 0] · [ocultar Ana] · [expressão Ana, triste]'],
  ['Áudio', '[música Tema | 2s] · [parar música] · [ambiente Chuva] · [efeito Porta]'],
  ['Variáveis', '~ afinidade += 1 · ~ ajudou_ana alterna · ~ inventario += chave'],
  ['Condição', '[se afinidade >= 2 e (a == falso ou b tem chave) -> Cena | senão -> Outra]'],
  ['Escolha', '? Ajudar -> Cena | se afinidade >= 1 | ~ ajudou_ana = verdadeiro'],
  ['Outros', '[ir Cena] · [tremer 0,5] · [flash] · [cortina escurecer 1] · [fim]'],
];

export function ScriptHelp() {
  const [open, setOpen] = useState(false);
  return (
    <div className="script-help">
      <button className="mini" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? '▾' : '▸'} Ajuda da sintaxe</button>
      {open && (
        <table>
          <tbody>
            {ROWS.map(([k, v]) => <tr key={k}><th>{k}</th><td><code>{v}</code></td></tr>)}
          </tbody>
        </table>
      )}
      {open && (
        <p className="hint" style={{ fontSize: 12, margin: 0 }}>
          Tab completa personagens, comandos, variáveis, mídias e cenas (Alt+↑↓ escolhe outra sugestão, Esc fecha; sem nada para completar o Tab não faz nada, e Shift+Tab sai do campo).
          Uma linha por comando. Linhas “?” seguidas formam uma escolha; uma linha em branco separa escolhas.
          Use ? no lugar de um nome para deixar a escolher. Comparações: == != &gt; &gt;= &lt; &lt;= tem, não tem; junte com e / ou, agrupe com ( ), inverta com não ( ).
        </p>
      )}
    </div>
  );
}
