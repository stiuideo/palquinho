/** Filtro SVG que deixa os contornos levemente tremidos, como recorte de papel. Usado pela classe .pc. */
export function WobbleFilter() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <filter id="w">
        <feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves={2} seed={4} />
        <feDisplacementMap in="SourceGraphic" scale={3} />
      </filter>
    </svg>
  );
}
