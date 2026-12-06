/** Tailwind max-width class applied to the dialog panel per size. */
export const dialogWidths = {
  sm: 'max-w-md',
  /** 500px: a question with two lists under it (Currency-2 · 9). */
  confirm: 'max-w-[31.25rem]',
  /** 520px: the mockup's desktop `Sheet` (the profile menu, board 961270). */
  sheet: 'max-w-[32.5rem]',
  /** 560px: the deal calculator (Money 4 · 23). */
  form: 'max-w-[35rem]',
  /** 620px: the automation wizard (Auto-1 · 6–8). */
  wizard: 'max-w-[38.75rem]',
  /** 640px: the month's utility bill and the item wizard (Wallets-2 · 13, Wallets-3 · 14–17). */
  bill: 'max-w-[40rem]',
  md: 'max-w-2xl',
  lg: 'max-w-3xl',
  xl: 'max-w-4xl',
  /** The plan of the month (budget rework W4): the whole window less 32 px margins, 1152 px at most; a full-height sheet on a phone. */
  wide: 'max-w-[min(72rem,calc(100vw-4rem))]',
} as const

export type DialogSize = keyof typeof dialogWidths

export interface DialogProps {
  /** Controlled open state; omit for an uncontrolled dialog. */
  open?: boolean
  title: string
  description?: string
  /** Tailwind max-width class for the panel. */
  size?: DialogSize
  /** Name of the layer for `data-overlay` (docs/ui-overlays.md; check-layout opens it by that). */
  overlay?: string
  /**
   * A menu or a list without fields: opening focuses the panel, not its first row. Every dialog has the mockup's
   * `Sheet` look (boards 32774, 961270): no rules, a 20 px title, a 44 px round «×», 24 px sides (16 px on a phone).
   */
  plain?: boolean
}
