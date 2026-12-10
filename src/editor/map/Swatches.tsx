/** Fileira de bolinhas de cor + botão Excluir, mostrada sobre o item selecionado. */
export function Swatches({ colors, current, onPick, onDelete, style }: {
  colors: string[];
  current: string;
  onPick: (c: string) => void;
  onDelete: () => void;
  style?: React.CSSProperties;
}) {
  return (
    <div className="swatches" style={style} onPointerDown={(e) => e.stopPropagation()}>
      {colors.map((c) => (
        <button key={c} aria-label={`Cor ${c}`} aria-pressed={c === current} onClick={() => onPick(c)}
          className="swatch" style={{ background: c }} />
      ))}
      <button className="mini" onClick={onDelete}>Excluir</button>
    </div>
  );
}
