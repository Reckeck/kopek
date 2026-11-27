import { computed } from 'vue'
import type { LocationQuery } from 'vue-router'
import { type QueryClient, useMutation } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { SECURITY_STATE_QUERY_KEY, useSecurityState } from '@/shared/api/security-state'
import { useSettingsStore } from '@/shared/store/settings'

/**
 * The crypto module's own screens. Below protection level 3, or switched off in Settings › «Модули», they lead to the
 * module's explain screen instead; the router, the command palette and «Что нового» read this one list.
 */
export const CRYPTO_MODULE_ROUTES: readonly string[] = [
  'capital-crypto',
  'crypto-positions',
  'capital-asset',
  'capital-position',
]

/**
 * Views of other pages that belong to the module (Q49): «Операции» › `?view=crypto`. The gate reads the view, not the
 * route name; `tour` is the view's tour id, which «Что нового» points at.
 */
export const CRYPTO_MODULE_VIEWS: readonly { route: string; key: string; value: string; tour: string }[] = [
  { route: 'transactions', key: 'view', value: 'crypto', tour: 'crypto-operations' },
]

/** The screen a crypto route leads to while the module is hidden. */
export const CRYPTO_MODULE_OFF_ROUTE = 'crypto-module'

/** Whether a route name belongs to the crypto module. */
export function isCryptoModuleRoute(name: unknown): boolean {
  return typeof name === 'string' && CRYPTO_MODULE_ROUTES.includes(name)
}

/** Whether a location shows the module: one of its routes, or its view of another page. */
export function isCryptoModuleLocation(name: unknown, query: LocationQuery = {}): boolean {
  return (
    isCryptoModuleRoute(name) ||
    CRYPTO_MODULE_VIEWS.some((view) => view.route === name && query[view.key] === view.value)
  )
}

/** Whether a «Что нового» point (a route or a view's tour id) shows the module. */
function isCryptoModulePoint(route: string | undefined): boolean {
  return isCryptoModuleRoute(route) || CRYPTO_MODULE_VIEWS.some((view) => view.tour === route)
}

/** The module works from level 3 on (spec E11) and shows unless the user switched it off. */
export function cryptoModuleOn(level: SecurityLevel | null | undefined, switchedOff: boolean): boolean {
  return level === 'crypto' && !switchedOff
}

/**
 * The crypto module as the UI sees it: `on` — its screens, rows, cards and coin pickers show; `reachable` — the vault
 * is at level 3, so Settings offers the switch rather than the raise. A hand-kept crypto or exchange wallet below
 * level 3 is an ordinary account and is not hidden by this.
 */
export function useCryptoModule() {
  const security = useSecurityState()
  const settings = useSettingsStore()
  const level = computed(() => security.data.value?.level ?? null)
  const reachable = computed(() => level.value === 'crypto')
  const switchedOff = computed(() => settings.vault?.crypto_module_off === true)
  const on = computed(() => cryptoModuleOn(level.value, switchedOff.value))
  /** The level has arrived: before it the module reads as off, which must not flash a «raise» offer. */
  const known = computed(() => security.data.value !== undefined)
  return { level, reachable, switchedOff, on, known }
}

/** Switch the module on (`true`) or off; its data stays either way. */
export function useCryptoModuleSwitch() {
  const settings = useSettingsStore()
  return useMutation({
    mutationFn: (on: boolean) => settings.updateVault({ crypto_module_off: !on }),
    meta: { success: 'settings.saved', error: 'settings.saveFailed' },
  })
}

/**
 * The same answer for a navigation guard, before any component asks: the level from the query cache (asked again once stale),
 * the switch from the vault settings (loaded if they are not yet). A locked vault answers nothing: `null`, the
 * unlock guard decides.
 */
export async function resolveCryptoModule(client: QueryClient): Promise<boolean | null> {
  try {
    // `fetchQuery`, not `ensureQueryData`: a level invalidated by the raise is asked again, not read stale.
    const state = await client.fetchQuery({
      queryKey: [SECURITY_STATE_QUERY_KEY],
      queryFn: () => call<SecurityState>('security_state'),
    })
    const settings = useSettingsStore()
    if (!settings.vault) await settings.loadVault()
    return cryptoModuleOn(state.level, settings.vault?.crypto_module_off === true)
  } catch {
    return null
  }
}

/** A «Что нового» entry: only the parts this file reads. */
interface NewsEntry {
  points: { route?: string }[]
}

/**
 * «Что нового» without what points at the hidden module: its points go, and an entry left with none goes too. With
 * the module on, everything stays.
 */
export function withoutHiddenModule<Entry extends NewsEntry>(entries: readonly Entry[], on: boolean): Entry[] {
  if (on) return [...entries]
  return entries.flatMap((entry) => {
    const points = entry.points.filter((point) => !isCryptoModulePoint(point.route))
    return points.length || !entry.points.length ? [{ ...entry, points }] : []
  })
}
