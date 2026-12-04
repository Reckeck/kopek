/** Slice colours in order, static class names so Tailwind sees them; `swatch` is the same colour for a legend dot. */
export const DONUT_TONES = [
  { fill: 'fill-chart-actual', swatch: 'bg-chart-actual' },
  { fill: 'fill-chart-reference', swatch: 'bg-chart-reference' },
  { fill: 'fill-chart-over', swatch: 'bg-chart-over' },
  { fill: 'fill-chart-bank', swatch: 'bg-chart-bank' },
  { fill: 'fill-chart-accent', swatch: 'bg-chart-accent' },
  { fill: 'fill-chart-crypto', swatch: 'bg-chart-crypto' },
  { fill: 'fill-chart-property', swatch: 'bg-chart-property' },
] as const
