import { swatchBackground, type CatalogColor } from '../lib/catalog';

/** Small decorative dot of a colour (the colour name is always written nearby). */
export function ColorSwatch({ color, size = 12 }: { color: CatalogColor; size?: number }) {
  return (
    <span
      className="inline-block shrink-0 rounded-full border border-slate-400"
      style={{ width: size, height: size, background: swatchBackground(color) }}
      aria-hidden="true"
    />
  );
}
