/** The newest of a list of moments (RFC 3339), or null when none is set: the last backup, the last sync. */
export function newestAt(moments: readonly (string | null | undefined)[]): string | null {
  return moments.reduce<string | null>((best, at) => (at && (!best || at > best) ? at : best), null)
}

/** The vault card's facts (Q18) and the profile rows a desktop leaves to the sidebar. */
export type VaultFactId = 'level' | 'sync' | 'backup'

/** «Настройки» and «Заблокировать» sit in the desktop sidebar: the profile menu lists them only on a phone (Q18 a). */
export const SIDEBAR_ROWS: readonly string[] = ['settings', 'lock']

/** The navigation rows for a screen: all of them on a phone, the ones the sidebar lacks on a desktop. */
export function navRowIds(ids: readonly string[], phone: boolean): string[] {
  return phone ? [...ids] : ids.filter((id) => !SIDEBAR_ROWS.includes(id))
}
