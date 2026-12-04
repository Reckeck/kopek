import type { Component } from 'vue'

export type ListRowTone = 'ink' | 'positive' | 'negative'

/**
 * `default` is 56 px; `withControl` is 64 px, for a row with a switch beside it (keeps the 40 px hit area clear of the floating button);
 * `roomy` is 64 px with a 16 px title, a 13 px subtitle and a 16 px value (Operations «Впереди», board 375046);
 * `large` is 64 px with Body L 16 title and value and a Body 14 subtitle (the accounts list rows of the mockup).
 * `compact` is 44 px with Body 14 (a menu of a dozen rows that must fit a phone without scrolling).
 */
export type ListRowSize = 'default' | 'withControl' | 'roomy' | 'large' | 'compact'

export interface ListRowProps {
  title: string
  subtitle?: string
  /** Icon in the round mark at the start; without it there is no mark. */
  icon?: Component
  /** The figure at the end, already formatted (or use the `#value` slot for a `<Money>`). */
  value?: string
  /** Colour of the value: ink by default, positive green, negative red. */
  tone?: ListRowTone
  size?: ListRowSize
  /** The subtitle wraps instead of being cut off: a sentence the user has to read whole. */
  wrapSubtitle?: boolean
}
