import type { RouteLocationRaw } from 'vue-router'

/**
 * One account page (owner, 27.11, Q33/Q49: fewer nested pages): the account, its balance history and its statement are
 * `?view=` of `/stores/:id` (once `/stores/:id/history` and `/stores/:id/statement`); its settings (once
 * `/stores/:id/settings`) are a sheet over the account, `?view=settings`.
 */
export const WALLET_VIEWS = ['account', 'history', 'statement'] as const

export type WalletView = (typeof WALLET_VIEWS)[number]

/** What a `?view=` may name: a view, or the settings sheet over the account. */
export type WalletTarget = WalletView | 'settings'

/** The view a `?view=` names; the account for anything else, the settings sheet included. */
export function walletViewOf(value: unknown): WalletView {
  return WALLET_VIEWS.find((view) => view === value) ?? 'account'
}

/** Whether a `?view=` opens the settings sheet. */
export function walletSettingsOpen(value: unknown): boolean {
  return value === 'settings'
}

/** The query of a view or the sheet: the account has none. */
export function walletQuery(target: WalletTarget): Record<string, string> {
  return target === 'account' ? {} : { view: target }
}

/** Where an account's view or its settings sheet is. */
export function walletLocation(id: string, target: WalletTarget = 'account'): RouteLocationRaw {
  return { name: 'wallet', params: { id }, query: walletQuery(target) }
}
