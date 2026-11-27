import type { RouteLocationRaw } from 'vue-router'

import { VIEW_TOURS } from './tours'

/** The route that shows one wallet (its history, statement and settings are its views, Q49): a tour needs a wallet. */
const WALLET_ROUTE = 'wallet'
/** A What's-new point may open a settings group instead of a screen. */
const SETTINGS_PREFIX = 'settings:'

/**
 * Where to go to see a route's tour: the route, with `?tour=` so the shell
 * starts it there; a wallet route opens `walletId` (the first wallet).
 */
export function tourLocation(route: string, walletId: string | null): RouteLocationRaw | null {
  // `settings:<group>[:<section>]` opens the settings window over the current screen.
  if (route.startsWith(SETTINGS_PREFIX)) {
    const [group, section] = route.slice(SETTINGS_PREFIX.length).split(':')
    return { query: section ? { settings: group, section } : { settings: group } }
  }
  // The sign-in tour belongs to the screen before a vault is open.
  if (route === 'unlock') return null
  // A view's tour (Q33) opens its page on that view.
  for (const [page, views] of Object.entries(VIEW_TOURS)) {
    const view = Object.entries(views.tours).find(([, id]) => id === route)?.[0]
    if (!view) continue
    const query = { [views.key]: view, tour: route }
    if (page !== WALLET_ROUTE) return { name: page, query }
    return walletId ? { name: page, params: { id: walletId }, query } : null
  }
  if (route === WALLET_ROUTE) {
    return walletId ? { name: route, params: { id: walletId }, query: { tour: route } } : null
  }
  return { name: route, query: { tour: route } }
}
