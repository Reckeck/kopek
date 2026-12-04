import { cva, type VariantProps } from 'class-variance-authority'

/**
 * The one hover + keyboard-focus look of everything that opens something (owner, 2026-12-04). States only change
 * colour, background and ring (box-shadow): never size, border, padding or weight, so nothing moves. A background hover
 * is for the mouse only (`pointer-fine:`); the keyboard ring shows on `:focus-visible`.
 * - `row`: a list, table or picker row; the ring sits inside the row.
 * - `card`: a tile or card that opens something; the tint lies over the card colour (an inset shadow), the ring sits
 *   outside, with a gap.
 * - `text`: a link in a sentence or a heading; the colour turns ink, or with `underline` the text is underlined.
 * - `overlay`: an invisible full-row button over a row; it paints the hover and the ring of the row it covers.
 */
const ROW_STATES =
  'pointer-fine:hover:bg-hover focus-visible:bg-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset'

/** The bleed row paints on `::before`; the cancels win over a `row` Button's own states when merged by `cn`. */
const BLEED_STATES = [
  'relative isolate px-0 pointer-fine:hover:bg-transparent focus-visible:bg-transparent focus-visible:ring-0',
  'before:absolute before:inset-y-0 before:-inset-x-2 before:-z-10 before:rounded-md before:transition-colors',
  'pointer-fine:hover:before:bg-hover focus-visible:before:bg-hover',
  'focus-visible:before:ring-2 focus-visible:before:ring-ring focus-visible:before:ring-inset',
]

export const interactiveVariants = cva('outline-none transition-colors', {
  variants: {
    kind: {
      row: '',
      card: [
        'pointer-fine:hover:shadow-[inset_0_0_0_100vmax_var(--color-hover)]',
        'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background',
      ],
      text: 'rounded-sm focus-visible:ring-2 focus-visible:ring-ring',
      overlay:
        'absolute inset-0 rounded-[inherit] pointer-fine:hover:bg-hover focus-visible:bg-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
    },
    underline: { true: '', false: '' },
    /**
     * A row with no padding of its own: the tint and the ring are drawn 8 px past the text on each side by a pseudo
     * element, so the row's box, its rule and its text stay where they were.
     */
    bleed: { true: '', false: '' },
  },
  compoundVariants: [
    { kind: 'text', underline: false, class: 'hover:text-foreground' },
    { kind: 'text', underline: true, class: 'underline-offset-2 hover:underline' },
    { kind: 'row', bleed: false, class: ROW_STATES },
    { kind: 'row', bleed: true, class: BLEED_STATES },
  ],
  defaultVariants: { kind: 'row', underline: false, bleed: false },
})

export type InteractiveVariants = VariantProps<typeof interactiveVariants>
