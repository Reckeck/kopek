import type { Component } from 'vue'

/** `row` is the 36 px circle of an operations row (board 438602). */
export type IconBadgeSize = 'sm' | 'row' | 'md' | 'lg'
export type IconBadgeTone = 'neutral' | 'positive'

export interface IconBadgeProps {
  /** The glyph: a lucide component (see `store-icons.ts` for the store ones). */
  icon: Component
  size?: IconBadgeSize
  /** `positive` (soft green) marks income; `neutral` is the sunken surface. */
  tone?: IconBadgeTone
}
