// Matemática da câmera do mapa: onde o quadro está (x, y) e o zoom (z).
// Um ponto do mundo (wx, wy) aparece na tela em (x + wx * z, y + wy * z).

export interface View {
  x: number;
  y: number;
  z: number;
}

export const MIN_ZOOM = 0.3;
export const MAX_ZOOM = 2.5;
export const START_VIEW: View = { x: 0, y: 0, z: 1 };

const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

/** Zoom para `nz` mantendo parado o ponto da tela (mx, my), ex.: o ponteiro do mouse. */
export function zoomAt(v: View, mx: number, my: number, nz: number): View {
  const z = clampZoom(nz);
  return { z, x: mx - ((mx - v.x) * z) / v.z, y: my - ((my - v.y) * z) / v.z };
}

/** Converte um ponto da tela para o mundo do mapa. */
export const toWorld = (v: View, sx: number, sy: number) => ({ x: (sx - v.x) / v.z, y: (sy - v.y) / v.z });

/** Enquadra todas as caixas [x0, y0, x1, y1] numa área W x H, com margem. Nunca passa de 100%. */
export function fitView(boxes: [number, number, number, number][], W: number, H: number, pad = 48): View {
  if (boxes.length === 0) return START_VIEW;
  const x0 = Math.min(...boxes.map((b) => b[0])), y0 = Math.min(...boxes.map((b) => b[1]));
  const x1 = Math.max(...boxes.map((b) => b[2])), y1 = Math.max(...boxes.map((b) => b[3]));
  const z = clampZoom(Math.min(1, (W - pad * 2) / Math.max(1, x1 - x0), (H - pad * 2) / Math.max(1, y1 - y0)));
  return { z, x: (W - (x1 - x0) * z) / 2 - x0 * z, y: (H - (y1 - y0) * z) / 2 - y0 * z };
}
