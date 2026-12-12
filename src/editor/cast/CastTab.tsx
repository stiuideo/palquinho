import {
  addCharacter, addImportedSprite, characterUseCount, addExpression, characterNameProblem, CHAR_COLORS, deleteCharacter,
  expressionNameProblem, removeExpression, renameExpression, setExpressionAsset, updateCharacter,
} from '../../shared/characters';
import type { Character } from '../../shared/types';
import { editor, useEditor } from '../store';
import { NameInput } from '../ui/NameInput';
import { ask, notify } from '../ui/feedback';
import { ImagePicker } from './ImagePicker';

export function CastTab() {
  const project = useEditor((s) => s.project)!;
  const selected = useEditor((s) => s.selectedChar);
  const cur = project.characters.find((c) => c.id === selected) ?? project.characters[0] ?? null;

  const create = () => {
    let id = '';
    editor.edit((p) => { const r = addCharacter(p); id = r.id; return r.project; });
    editor.selectChar(id);
  };

  return (
    <section className="page" aria-label="Elenco">
      <div className="page-list">
        <h2>Elenco</h2>
        {project.characters.map((c) => (
          <button key={c.id} className="list-item" aria-pressed={c.id === cur?.id} onClick={() => editor.selectChar(c.id)}>
            <span style={{ width: 22, height: 22, border: '2.5px solid var(--tinta)', borderRadius: '50%', background: c.color, flex: 'none' }} />
            <span style={{ flex: 1 }}>
              <b>{c.name}</b><br />
              <span className="hint" style={{ fontSize: 12 }}>{c.sprites.length} {c.sprites.length === 1 ? 'expressão' : 'expressões'}</span>
            </span>
          </button>
        ))}
        <button className="b" style={{ ['--bg' as string]: 'var(--salvia)' }} onClick={create}>+ Personagem</button>
      </div>
      {cur ? <Form key={cur.id} c={cur} /> : (
        <div className="pc page-empty">
          <b style={{ font: "800 20px 'Bricolage Grotesque', sans-serif" }}>Nenhum personagem ainda</b>
          <p>Cadastre quem aparece na história: nome, cor, retrato e as expressões (sprites).</p>
          <button className="b" style={{ ['--bg' as string]: 'var(--salvia)' }} onClick={create}>+ Criar o primeiro personagem</button>
        </div>
      )}
    </section>
  );
}

function Form({ c }: { c: Character }) {
  const project = useEditor((s) => s.project)!;
  const upd = (patch: Parameters<typeof updateCharacter>[2]) => editor.edit((p) => updateCharacter(p, c.id, patch));
  const uses = characterUseCount(project, c.id);

  const onDelete = async () => {
    const r = await ask({
      title: `Excluir personagem “${c.name}”?`,
      message: uses
        ? `Ele aparece em ${uses} ${uses === 1 ? 'comando ou fala' : 'comandos e falas'} das cenas. “Manter” deixa tudo nas cenas: as falas viram narração e os outros comandos ficam sem personagem, para você escolher outro. “Apagar” tira esses comandos e falas das cenas.`
        : 'Ele não aparece em nenhuma cena.',
      buttons: uses
        ? [
            { label: 'Cancelar', value: 'cancel' },
            { label: 'Excluir e manter comandos e falas', value: 'keep', color: 'var(--mostarda)' },
            { label: 'Excluir e apagar comandos e falas', value: 'remove', color: 'var(--coral)' },
          ]
        : [{ label: 'Cancelar', value: 'cancel' }, { label: 'Excluir', value: 'remove', color: 'var(--coral)' }],
    });
    if (r !== 'keep' && r !== 'remove') return;
    editor.edit((p) => deleteCharacter(p, c.id, r));
    editor.selectChar(null);
    notify('Personagem excluído.');
  };

  const onRemoveExpression = async (i: number, name: string) => {
    const r = await ask({
      title: `Remover a expressão “${name}”?`,
      message: 'Os comandos que usam essa expressão ficam sem expressão, para você escolher outra. A imagem continua no projeto.',
      buttons: [{ label: 'Cancelar', value: 'cancel' }, { label: 'Remover', value: 'remove', color: 'var(--coral)' }],
    });
    if (r === 'remove') editor.edit((p) => removeExpression(p, c.id, i));
  };

  return (
    <div className="pc page-form">
      <div className="row" style={{ alignItems: 'flex-start', gap: 16 }}>
        <div style={{ flex: 1, minWidth: 200 }}>
          <NameInput id="char-name" label="Nome" value={c.name} validate={(n) => characterNameProblem(project, n, c.id)}
            onCommit={(name) => upd({ name })} />
        </div>
        <div>
          <span className="lab">Cor do nome</span>
          <div className="row" style={{ gap: 6 }}>
            {CHAR_COLORS.map((h) => (
              <button key={h} aria-label={`Cor ${h}`} aria-pressed={c.color === h} onClick={() => upd({ color: h })}
                style={{ width: 30, height: 30, borderRadius: '50%', cursor: 'pointer', background: h, border: '2.5px solid var(--tinta)',
                  boxShadow: c.color === h ? '0 0 0 3px var(--marfim), 0 0 0 5.5px var(--tinta)' : 'none' }} />
            ))}
          </div>
        </div>
      </div>

      <div>
        <span className="lab">Retrato na caixa de texto</span>
        <ImagePicker label="Retrato" value={c.portrait} onChange={(portrait) => upd({ portrait })}
          onImported={(a) => editor.edit((p) => addImportedSprite(p, c.id, a))} />
      </div>

      <div>
        <span className="lab">Expressões (sprites)</span>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 12 }}>
          {c.sprites.map((s, i) => (
            <div key={i} style={{ border: '2.5px solid var(--tinta)', borderRadius: 6, background: 'var(--papel)', padding: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <ImagePicker label={`Imagem da expressão ${s.expression}`} size={96} value={s.asset}
                onChange={(a) => editor.edit((p) => setExpressionAsset(p, c.id, i, a))} />
              <NameInput id={`expr-${i}`} label="Nome" value={s.expression} validate={(n) => expressionNameProblem(c, n, i)}
                onCommit={(n) => editor.edit((p) => renameExpression(p, c.id, i, n))} />
              {c.sprites.length > 1 && (
                <button className="mini" style={{ alignSelf: 'flex-start' }} aria-label={`Remover expressão ${s.expression}`}
                  onClick={() => onRemoveExpression(i, s.expression)}>Remover</button>
              )}
            </div>
          ))}
          <button onClick={() => editor.edit((p) => addExpression(p, c.id))}
            style={{ border: '2.5px dashed var(--tinta)', borderRadius: 6, background: 'none', minHeight: 100, font: "700 14px 'DM Sans', sans-serif", cursor: 'pointer' }}>
            + expressão<br /><span style={{ fontWeight: 400, fontSize: 12 }}>PNG, JPG ou WebP</span>
          </button>
        </div>
      </div>

      <div>
        <span className="lab">Como aparece no jogo</span>
        <div style={{ padding: '12px 16px', background: 'rgba(52,48,58,.9)', borderRadius: 8, color: '#F4F1EA' }}>
          <b style={{ color: c.color, filter: 'brightness(1.5)' }}>{c.name}</b>
          <div>Você chegou! Achei que ia perder.</div>
        </div>
      </div>

      <div className="form-foot">
        <button className="b" style={{ ['--bg' as string]: 'var(--marfim)' }} onClick={onDelete}>Excluir personagem</button>
      </div>
    </div>
  );
}
