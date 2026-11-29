import type { RouteLocationRaw } from 'vue-router'

/**
 * One account page (owner, 27.11, Q33/Q49: fewer nested pages): the account, its balance history and its statement are
 * `?view=` of `/stores/:id` (once `/stores/:id/history` and `/stores/:id/statement`). Its settings sit on the account's
 * own view (Q68): no sheet, no `?view=settings`.
 */
export const WALLET_VIEWS = ['account', 'history', 'statement'] as const

export type WalletView = (typeof WALLET_VIEWS)[number]

/** The view a `?view=` names; the account for anything else. */
export function walletViewOf(value: unknown): WalletView {
  return WALLET_VIEWS.find((view) => view === value) ?? 'account'
}

/** The query of a view: the account has none. */
export function walletQuery(view: WalletView): Record<string, string> {
  return view === 'account' ? {} : { view }
}

/** Where an account's view is. */
export function walletLocation(id: string, view: WalletView = 'account'): RouteLocationRaw {
  return { name: 'wallet', params: { id }, query: walletQuery(view) }
}
