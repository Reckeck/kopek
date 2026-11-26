export type CardSize = 'sm' | 'md'

export interface CardProps {
  /** `sm` for dense lists and dashboard widgets; `md` is the default. */
  size?: CardSize
  /** No section padding: the content lays out its own (a card head + full-width rows, board 459404). */
  flush?: boolean
}
