/**
 * The one size scale of every control (owner 08.12: inputs, selects, buttons, the textarea fit each other).
 * Heights are fixed: a control row lines up because every part of it has the same height, not by a screen's own class.
 *
 * - `sm` 32 px — compact toolbars, filters, table rows, chips.
 * - `default` 40 px — every form field and form button.
 * - `lg` 48 px — a big primary action only, never a field.
 *
 * Not on the scale, on purpose:
 * - a list row (`SettingRow`, `PickerAllRow`, the wallet tree's `StoreTreeRow`, a `variant="row"` / `size="block"`
 *   button) is content: its height is the list's rhythm, not a control's size;
 * - a cell of a pick grid (the emoji grid) is content too;
 * - `Button size="icon-lg"` (44 px, round) is the top bar's search / profile / close button: chrome of the shell, never
 *   beside a field or a form button, so it has no row to line up with and keeps the mockup's 44 px.
 */
export type ControlSize = 'sm' | 'default' | 'lg'

/** A field is never `lg`. */
export type FieldSize = Exclude<ControlSize, 'lg'>

export const CONTROL_HEIGHT: Record<ControlSize, string> = {
  sm: 'h-8',
  default: 'h-10',
  lg: 'h-12',
}

/** A square control (an icon button) of the same scale. */
export const CONTROL_SQUARE: Record<ControlSize, string> = {
  sm: 'size-8',
  default: 'size-10',
  lg: 'size-12',
}

/** The look every field-like control shares: an input, a select, a picker's trigger, the amount field. */
export const FIELD_SURFACE = 'rounded-md border border-strong bg-card text-sm transition-colors'

/** Side padding of a field, the same at every size. */
export const FIELD_PADDING = 'px-3'

/** Height + padding of a field per size. */
export const FIELD_SIZE: Record<FieldSize, string> = {
  sm: `${CONTROL_HEIGHT.sm} ${FIELD_PADDING}`,
  default: `${CONTROL_HEIGHT.default} ${FIELD_PADDING}`,
}

/** A textarea is as tall as its rows: 3 by default, 2–6 allowed; it neither grows nor resizes. */
export const TEXTAREA_ROWS = { min: 2, default: 3, max: 6 } as const

export function textareaRows(rows: number | undefined): number {
  const wanted = Number.isFinite(rows) ? Math.round(rows as number) : TEXTAREA_ROWS.default
  return Math.min(TEXTAREA_ROWS.max, Math.max(TEXTAREA_ROWS.min, wanted))
}
