/** Every row the profile menu can show, in the order it shows them: the places first, the vault's own actions last. */
export const MENU_ROW_IDS = [
  'settings',
  'rules',
  'automations',
  'planned',
  'notifications',
  'sync',
  'backup',
  'tools',
  'raise',
  'switch',
  'forget',
  'lock',
] as const
export type MenuRowId = (typeof MENU_ROW_IDS)[number]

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
}

/** «Настройки» and «Заблокировать» sit in the desktop sidebar: the menu lists them only on a phone (Q18 a). */
const SIDEBAR_ROWS: readonly MenuRowId[] = ['settings', 'lock']
const VAULT_ROWS: readonly MenuRowId[] = ['backup', 'raise', 'switch', 'forget']

function shows(id: MenuRowId, context: MenuRowContext): boolean {
  if (!context.phone && SIDEBAR_ROWS.includes(id)) return false
  if (context.sandbox && VAULT_ROWS.includes(id)) return false
  if (id === 'raise') return context.canRaise
  if (id === 'switch' || id === 'lock') return context.encrypted
  if (id === 'forget') return context.inHistory
  return true
}

/** The profile menu's rows for a screen and a vault (Q70: one list, one row style, no row twice). */
export function menuRowIds(context: MenuRowContext): MenuRowId[] {
  return MENU_ROW_IDS.filter((id) => shows(id, context))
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
