import React from 'react';
import type { Project, VarType } from '../shared/types';
import { uid } from '../shared/util';
import { bridge } from './bridge';
import { assetUrl } from './StagePreview';
import { Field, Sel, ValueInput, defaultFor } from './ui';
import { deleteAsset, deleteCharacter, renameVariable } from './project-ops';

type Edit = (fn: (d: Project) => void, key?: string) => void;
const CHAR_COLORS = ['#C2566B', '#3F7FA6', '#B8892A', '#4F8A5F', '#7A64A8', '#C0643F'];

export function CastPanel({ p, edit }: { p: Project; edit: Edit }) {
  const images = p.assets.filter((a) => a.kind === 'image').map((a) => ({ value: a.id, label: a.name }));
  const upd = (id: string, fn: (c: Project['characters'][number]) => void, key?: string) =>
    edit((d) => fn(d.characters.find((c) => c.id === id)!), key ? key + id : undefined);
  return (
    <div className="panel-body">
      <button className="b sm" style={{ ['--bg' as string]: '#8DB596' }}
        onClick={() => edit((d) => d.characters.push({ id: uid('ch_'), name: `Personagem ${d.characters.length + 1}`, color: CHAR_COLORS[d.characters.length % CHAR_COLORS.length], sprites: [] }))}>
        + Personagem
      </button>
      {p.characters.length === 0 && <div className="hint">Nenhum personagem ainda. Cadastre nome, cor, expressões (sprites) e retrato.</div>}
      {p.characters.map((c) => (
        <div className="card" key={c.id} data-char-card={c.name}>
          <div className="row">
            <input className="in grow" aria-label="Nome do personagem" value={c.name} onChange={(e) => upd(c.id, (x) => { x.name = e.target.value; }, 'n')} />
            <input type="color" className="color" aria-label="Cor do nome" value={c.color} onChange={(e) => upd(c.id, (x) => { x.color = e.target.value; }, 'c')} />
            <button className="mini" title="Excluir personagem" onClick={() => { if (confirm(`Excluir ${c.name}? Os comandos dele também saem das cenas.`)) edit((d) => deleteCharacter(d, c.id)); }}>✕</button>
          </div>
          <Field label="Retrato na caixa de texto">
            <Sel value={c.portrait ?? ''} onChange={(v) => upd(c.id, (x) => { x.portrait = v || undefined; })} options={images} placeholder="— nenhum —" />
          </Field>
          <div className="lab">Expressões (sprites)</div>
          {c.sprites.map((s, i) => (
            <div className="row" key={i}>
              {assetUrl(p, s.asset) && <img className="thumb" src={assetUrl(p, s.asset)} alt="" />}
              <input className="in" style={{ width: 110 }} aria-label="Nome da expressão" value={s.expression} onChange={(e) => upd(c.id, (x) => { x.sprites[i].expression = e.target.value; }, 'e' + i)} />
              <Sel value={s.asset} onChange={(v) => upd(c.id, (x) => { x.sprites[i].asset = v; })} options={images} placeholder="imagem" />
              <button className="mini" onClick={() => upd(c.id, (x) => { x.sprites.splice(i, 1); })}>✕</button>
            </div>
          ))}
          <button className="mini wide" onClick={() => upd(c.id, (x) => { x.sprites.push({ expression: x.sprites.length ? `expressão ${x.sprites.length + 1}` : 'normal', asset: images[0]?.value ?? '' }); })}>+ expressão</button>
        </div>
      ))}
    </div>
  );
}

export function VarsPanel({ p, edit }: { p: Project; edit: Edit }) {
  const upd = (i: number, fn: (v: Project['variables'][number]) => void, key?: string) =>
    edit((d) => fn(d.variables[i]), key ? key + i : undefined);
  const add = () =>
    edit((d) => {
      let n = d.variables.length + 1;
      while (d.variables.some((v) => v.name === `variavel${n}`)) n++;
      d.variables.push({ name: `variavel${n}`, type: 'number', initial: 0 });
    });
  return (
    <div className="panel-body">
      <button className="b sm" style={{ ['--bg' as string]: '#E5876A' }} onClick={add}>+ Variável</button>
      <div className="hint">Números (afinidade, pontos), verdadeiro/falso (flags), texto e listas (inventário). Itens do inventário são uma lista.</div>
      {p.variables.map((v, i) => (
        <div className="card" key={i}>
          <div className="row">
            <input className="in grow" aria-label="Nome da variável" value={v.name}
              onChange={(e) => {
                const to = e.target.value.replace(/\s+/g, '_');
                edit((d) => { renameVariable(d, d.variables[i].name, to); d.variables[i].name = to; }, 'vn' + i);
              }} />
            <Sel value={v.type} onChange={(t) => upd(i, (x) => { x.type = t as VarType; x.initial = defaultFor(t as VarType); })}
              options={[{ value: 'number', label: 'número' }, { value: 'boolean', label: 'verdadeiro/falso' }, { value: 'text', label: 'texto' }, { value: 'list', label: 'lista' }]} />
            <button className="mini" title="Excluir variável" onClick={() => edit((d) => { d.variables.splice(i, 1); })}>✕</button>
          </div>
          <Field label="Valor inicial"><ValueInput type={v.type} value={v.initial} onChange={(val) => upd(i, (x) => { x.initial = val; }, 'vi')} /></Field>
        </div>
      ))}
    </div>
  );
}

export function MediaPanel({ p, edit }: { p: Project; edit: Edit }) {
  const importMedia = async () => {
    const items = await bridge.importMedia();
    if (!items.length) return;
    edit((d) => {
      for (const m of items) if (!d.assets.some((a) => a.file === m.file)) d.assets.push({ id: uid('a_'), kind: m.kind, name: m.name, file: m.file });
    });
  };
  return (
    <div className="panel-body">
      <button className="b sm" style={{ ['--bg' as string]: '#7FA8C9' }} onClick={importMedia}>Importar imagens e áudio</button>
      <div className="hint">Formatos: PNG, JPG, WebP e MP3. Os arquivos são copiados para a pasta do projeto.</div>
      {p.assets.length === 0 && <div className="hint">Nenhuma mídia ainda.</div>}
      {p.assets.map((a) => (
        <div className="card row" key={a.id}>
          {a.kind === 'image' ? <img className="thumb big" src={assetUrl(p, a.id)} alt="" /> : <audio controls src={assetUrl(p, a.id)} style={{ width: 150 }} />}
          <input className="in grow" aria-label="Nome da mídia" value={a.name}
            onChange={(e) => edit((d) => { d.assets.find((x) => x.id === a.id)!.name = e.target.value; }, 'an' + a.id)} />
          <button className="mini" title="Remover da biblioteca" onClick={() => { if (confirm(`Remover “${a.name}”? Os usos dela nas cenas são limpos.`)) edit((d) => deleteAsset(d, a.id)); }}>✕</button>
        </div>
      ))}
    </div>
  );
}
