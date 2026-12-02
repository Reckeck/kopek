import { isAdvancedLocation } from '@/shared/lib/app-level'

/** The menu's sections, in the order they show; inside a section the rows are in the order they show. */
export const MENU_GROUPS = [
  { id: 'sections', rows: ['automations', 'planned', 'notifications', 'tools'] },
  { id: 'vault', rows: ['sync', 'backup', 'raise', 'switch', 'forget', 'lock'] },
  { id: 'app', rows: ['settings', 'help'] },
] as const
export type MenuGroupId = (typeof MENU_GROUPS)[number]['id']

/** Every row the profile menu can show, section by section. */
export const MENU_ROW_IDS = MENU_GROUPS.flatMap((group) => group.rows)
export type MenuRowId = (typeof MENU_GROUPS)[number]['rows'][number]

/** What decides which rows a menu shows. */
export interface MenuRowContext {
  phone: boolean
  /** The sandbox is a copy to try things on: it has no backups, level or history of its own. */
  sandbox: boolean
  /** A vault with a password: switching needs it to come back, locking needs it to exist. */
  encrypted: boolean
  /** The open vault is a row of the history: forgetting removes that row. */
  inHistory: boolean
  /** Below the top protection level the menu offers the move up. */
  canRaise: boolean
  /** The advanced level shows: the rows of its screens (automations, planned) wait for it. */
  advanced: boolean
}

/** «Настройки» and «Заблокировать» sit in the desktop sidebar: the menu lists them only on a phone (Q18 a). */
const SIDEBAR_ROWS: readonly MenuRowId[] = ['settings', 'lock']
const VAULT_ROWS: readonly MenuRowId[] = ['backup', 'raise', 'switch', 'forget']

function shows(id: MenuRowId, context: MenuRowContext): boolean {
  if (!context.phone && SIDEBAR_ROWS.includes(id)) return false
  if (context.sandbox && VAULT_ROWS.includes(id)) return false
  // A row named like a route of the advanced level («Автоматизации», «Запланировано») leads there: it waits for the level.
  if (!context.advanced && isAdvancedLocation(id)) return false
  if (id === 'raise') return context.canRaise
  if (id === 'switch' || id === 'lock') return context.encrypted
  if (id === 'forget') return context.inHistory
  return true
}

/** A section of the menu with the rows it shows. */
export interface MenuGroup {
  id: MenuGroupId
  rows: MenuRowId[]
}

/** The profile menu's sections for a screen and a vault (Q70: one row style, no row twice); a section without rows is left out. */
export function menuGroups(context: MenuRowContext): MenuGroup[] {
  return MENU_GROUPS.map((group) => ({ id: group.id, rows: group.rows.filter((id) => shows(id, context)) })).filter(
    (group) => group.rows.length > 0,
  )
}

/** The same rows as one list, section after section. */
export function menuRowIds(context: MenuRowContext): MenuRowId[] {
  return menuGroups(context).flatMap((group) => group.rows)
}

/** The newest of a list of moments (RFC 3339), or null when none is set: the last backup, the last sync. */
export function newestAt(moments: readonly (string | null | undefined)[]): string | null {
  return moments.reduce<string | null>((best, at) => (at && (!best || at > best) ? at : best), null)
}

/** A vault's name for people: the file's name without its folders and its extension («Семья.wallet» → «Семья»). */
export function vaultTitle(path: string): string {
  const file = path.split(/[\\/]/).pop() ?? ''
  const dot = file.lastIndexOf('.')
  return dot > 0 ? file.slice(0, dot) : file
}

const LEVELS: readonly SecurityLevel[] = ['ledger', 'pin', 'crypto']

/** The protection level one step up, or null at the top. */
export function nextLevel(level: SecurityLevel): SecurityLevel | null {
  return LEVELS[LEVELS.indexOf(level) + 1] ?? null
}
