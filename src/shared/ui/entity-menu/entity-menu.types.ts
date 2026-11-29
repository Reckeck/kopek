import type { UiAction } from '@/shared/ui/context-menu'

export interface EntityMenuProps {
  /** What the row stands for. */
  target: EntityRef
  /** Its name, as the row shows it: the sheet's head, a new alert's ticker. */
  title: string
  /** The row's own actions (the ones of its «⋯»: edit, on/off, delete…), before the card's. */
  actions?: UiAction[]
  /** What «Открыть» does when the row's click leads elsewhere than the entity's card or page. */
  open?: () => void
  /** On touch: the line under the sheet's head. */
  description?: string
  disabled?: boolean
}
