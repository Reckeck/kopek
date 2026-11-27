/** Panel alignment against the trigger edge. */
export const dropdownMenuAligns = {
  start: 'start',
  center: 'center',
  end: 'end',
} as const

export type DropdownMenuAlign = keyof typeof dropdownMenuAligns

export interface DropdownMenuProps {
  /** Align the panel against the trigger edge; centred by default, `end` for «⋯» and menus at the window's edge. */
  align?: DropdownMenuAlign
}
