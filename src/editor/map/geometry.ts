// Desenho das setas e tamanho dos post-its (mesmas regras do protótipo).

import { NODE_H, NODE_W } from '../../shared/scenes';

export interface Pt {
  x: number;
  y: number;
}
/** Curva de A para B: [x1, y1, c1x, c1y, c2x, c2y, x2, y2]. */
export type Curve = [number, number, number, number, number, number, number, number];

/**
 * Se o destino está à direita, a seta sai da lateral direita e entra pela esquerda.
 * Senão, sai por baixo e entra pela lateral direita. Uma cena ligada a ela mesma faz um laço por cima.
 */
export function edgeCurve(a: Pt, b: Pt, self = false): Curve {
  if (self) {
    const x1 = a.x + NODE_W - 40, x2 = a.x + 40, y = a.y;
    return [x1, y, x1 + 30, y - 70, x2 - 30, y - 70, x2, y];
  }
  const midY = NODE_H / 2;
  if (b.x >= a.x + NODE_W - 10) {
    const x1 = a.x + NODE_W, y1 = a.y + midY, x2 = b.x, y2 = b.y + midY, dx = Math.max(35, (x2 - x1) / 2);
    return [x1, y1, x1 + dx, y1, x2 - dx, y2, x2, y2];
  }
  const x1 = a.x + NODE_W / 2, y1 = a.y + NODE_H, x2 = b.x + NODE_W, y2 = b.y + midY;
  return [x1, y1, x1, y1 + 60, x2 + 60, y2, x2, y2];
}

export const curvePath = (c: Curve) => `M${c[0]} ${c[1]}C${c[2]} ${c[3]} ${c[4]} ${c[5]} ${c[6]} ${c[7]}`;

/** Ponto do meio da curva (onde fica o rótulo). */
export const curveMid = (c: Curve): Pt => ({
  x: Math.round((c[0] + 3 * c[2] + 3 * c[4] + c[6]) / 8),
  y: Math.round((c[1] + 3 * c[3] + 3 * c[5] + c[7]) / 8),
});

/** Largura do post-it e número de linhas, conforme o texto (cresce até 240 px de largura). */
export function noteSize(text: string): { w: number; rows: number } {
  const lines = text.split('\n');
  const longest = Math.max(8, ...lines.map((l) => l.length));
  const w = Math.min(240, Math.max(130, longest * 10 + 28));
  const perLine = Math.max(8, Math.floor((w - 28) / 10));
  return { w, rows: lines.reduce((a, l) => a + Math.max(1, Math.ceil(l.length / perLine)), 0) };
}
/** Altura aproximada do post-it (para Ajustar à tela). */
export const noteHeight = (rows: number) => 20 + rows * 26;
