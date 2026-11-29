import type { UiAction, UiActionSource } from './context-menu.types'

/** Item rows shared by the context menu and the dropdown, so both look the same (board 373653 «Menu item»: 40 px, 12 px sides). */
export const MENU_ITEM_CLASS =
  'group/item flex min-h-10 cursor-pointer select-none items-center gap-2.5 rounded-md px-3 py-2 text-sm outline-none data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground'

/** Dangerous items: red text and icon, a red-tinted highlight. */
export const MENU_ITEM_DESTRUCTIVE_CLASS =
  'text-destructive data-[highlighted]:bg-destructive/10 data-[highlighted]:text-destructive [&_svg]:text-destructive'

/** Ordinary items keep their icon muted, so a red icon stands out. */
export const MENU_ITEM_ICON_CLASS = 'size-5 shrink-0 text-muted-foreground group-data-[highlighted]/item:text-current'

/** The menu panel (board 373653 «Popover»): 260 px wide at least, 6 px inside, 12 px corners. */
export const MENU_CONTENT_CLASS =
  'z-50 max-h-96 min-w-[16.25rem] overflow-y-auto rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-md'

/** Visible actions, with separators only between non-empty groups. */
export function visibleActions<T extends { hidden?: boolean }>(actions: T[]): T[] {
  return actions.filter((action) => !action.hidden)
}

/** The list a source gives now. */
export function resolveActions(source: UiActionSource): UiAction[] {
  return typeof source === 'function' ? source() : source
}
