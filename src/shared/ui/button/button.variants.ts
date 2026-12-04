import { cva, type VariantProps } from 'class-variance-authority'

import { interactiveVariants } from '../interactive/interactive.variants'

import { CHIP_CLASSES } from './chip-classes'

export const buttonVariants = cva(
  "touch-hit inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      /** Hover and pressed mix the foreground into the fill (`color-mix`), so no state needs its own colour. */
      variant: {
        default: [
          'bg-primary text-primary-foreground',
          'hover:bg-[color-mix(in_oklab,var(--primary),var(--primary-foreground)_14%)]',
          'active:bg-[color-mix(in_oklab,var(--primary),var(--primary-foreground)_24%)]',
        ],
        /** «Удалить» and other destructive actions (boards 971380, 466943, 1041047): a soft red fill, red text. */
        destructive: [
          'bg-destructive-soft text-destructive hover:text-destructive',
          'hover:bg-[color-mix(in_oklab,var(--destructive-soft),var(--destructive)_10%)]',
          'active:bg-[color-mix(in_oklab,var(--destructive-soft),var(--destructive)_18%)]',
        ],
        outline: [
          'border border-border bg-background',
          'hover:bg-[color-mix(in_oklab,var(--background),var(--foreground)_6%)]',
          'active:bg-[color-mix(in_oklab,var(--background),var(--foreground)_12%)]',
        ],
        secondary: [
          'bg-secondary text-secondary-foreground',
          'hover:bg-[color-mix(in_oklab,var(--secondary),var(--foreground)_8%)]',
          'active:bg-[color-mix(in_oklab,var(--secondary),var(--foreground)_14%)]',
        ],
        ghost: [
          'bg-transparent',
          'hover:bg-[color-mix(in_oklab,transparent,var(--foreground)_8%)]',
          'active:bg-[color-mix(in_oklab,transparent,var(--foreground)_14%)]',
        ],
        /** A button inside something that already wears the hover (a table row): no fill of its own, the ring stays. */
        bare: 'bg-transparent',
        /** A list or table row that is one big button: the shared row hover and inset ring, none of the ghost fill. */
        row: [interactiveVariants({ kind: 'row' }), 'bg-transparent focus-visible:ring-offset-0'],
        link: 'text-primary underline-offset-4 hover:underline',
        /** A select / filter / removable chip: a pill that turns ink when picked (`aria-pressed`, `data-state=on`). */
        chip: CHIP_CLASSES,
      },
      /** On a touch screen the text sizes and `icon` are at least 40px tall (rule 16; Button · Size 40px). */
      size: {
        default: 'h-9 px-4 py-2 touch-min',
        sm: 'h-8 rounded-md px-3 text-xs touch-min',
        lg: 'h-10 rounded-md px-8',
        icon: 'size-9 touch-min-square',
        'icon-sm': 'size-8 touch-hit-lg',
        /** The mockup's 44 px round top-bar button (Top bar · Search, Profile). */
        'icon-lg': 'size-11 rounded-full',
        /**
         * A form's foot (quick add, its edit): a 44 px action, and the square «⋯» of the same height beside it, so a row
         * of `action` + `icon-action` buttons lines up (owner 29.11: no mixed heights in one row).
         */
        action: 'h-11 px-4.5 text-base',
        'icon-action': 'size-11',
        /** A chip: compact pill with room for a count and a «×». */
        chip: 'h-8 gap-1.5 px-3 text-xs touch-min',
        /** A small «×» or icon inside a chip or a list row. */
        'icon-xs': 'size-6 rounded-sm touch-hit-lg',
        /** A list row or a card that is one big button: the content lays itself out. */
        block:
          'h-auto justify-start whitespace-normal rounded-md px-2 py-1.5 text-left font-normal pointer-coarse:min-h-10',
      },
    },
    /** A link inside a sentence keeps the line height: its `touch-hit` area is the target. */
    compoundVariants: [{ variant: 'link', class: 'pointer-coarse:min-h-0' }],
    defaultVariants: { variant: 'default', size: 'default' },
  },
)

export type ButtonVariants = VariantProps<typeof buttonVariants>

export type ButtonVariant = ButtonVariants['variant']

export type ButtonSize = ButtonVariants['size']

export interface ButtonProps {
  variant?: ButtonVariant
  size?: ButtonSize
  /**
   * Waiting for the action: the label stays in place (invisible) under a
   * spinner, so the button keeps its width (rule 17); it is disabled meanwhile.
   */
  loading?: boolean
  /**
   * Render the one child (a `RouterLink`, a trigger) with the button's look instead of a `<button>` around it: the
   * child takes the classes and attributes, so a link styled as a button stays a link.
   */
  asChild?: boolean
}
