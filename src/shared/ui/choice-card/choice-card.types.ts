import type { Component, HTMLAttributes } from 'vue'

export type ChoiceCardVariant = 'tile' | 'option'

export interface ChoiceCardProps {
  title: string
  description?: string
  /** A lucide icon; the `icon` slot takes anything else (an illustration). */
  icon?: Component
  /** The value in a `ChoiceCards` group; ignored outside one. */
  value?: string
  /** Outside a group: the card is the chosen one (`aria-pressed`). In a group the group's value decides. */
  selected?: boolean
  disabled?: boolean
  /** Why the card is disabled; shown instead of the description so nobody has to guess. */
  disabledReason?: string
  /** `tile` (default): centred, an icon on top. `option`: left-aligned, a radio dot at the title's end, for a short list of options. */
  variant?: ChoiceCardVariant
  class?: HTMLAttributes['class']
}

export interface ChoiceCardsProps {
  /** Accessible name of the group. */
  label?: string
  /** One card under another at every width (a list of ways with long lines), instead of the fluid tracks. */
  stacked?: boolean
  disabled?: boolean
  class?: HTMLAttributes['class']
}
