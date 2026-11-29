import type { DialogSize } from '@/shared/ui/dialog'

export interface FormDialogProps {
  open?: boolean
  title: string
  description?: string
  size?: DialogSize
  /** The `<form>` id; the footer's save button submits it, so it must be unique on the page. */
  formId: string
  /** The save button's text; `Save` by default. */
  submitLabel?: string
  /** A save in flight: the only thing that disables the save button (rule 13). */
  pending?: boolean
  /**
   * Show «Отмена» after the save button — only where the board draws one (1000421). By default the dialog's «×» is the
   * way out and the save button fills the footer (boards 995163, 1030248, 1011171; owner 28.11, Q56).
   */
  withCancel?: boolean
  /** Name of the layer for `data-overlay`. */
  overlay?: string
}
