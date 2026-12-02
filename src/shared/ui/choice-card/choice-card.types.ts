import type { Component, HTMLAttributes } from 'vue'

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
  class?: HTMLAttributes['class']
}

export interface ChoiceCardsProps {
  /** Accessible name of the group. */
  label?: string
  disabled?: boolean
  class?: HTMLAttributes['class']
}
