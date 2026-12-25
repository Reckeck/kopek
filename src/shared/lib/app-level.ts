import { computed } from 'vue'
import { useMutation } from '@tanstack/vue-query'

import { type GatedArea, type GatedView, isAreaLocation } from '@/shared/lib/gated-area'
import { useSettingsStore } from '@/shared/store/settings'

/**
 * The screens only the advanced level shows (spec app-levels, «Advanced level adds»). At the simple level they lead to
 * an explain screen with the switch; data in them stays reachable from the rows that name it (D2). The router, the
 * command palette, the navigation and «Что нового» read this one list.
 */
export const ADVANCED_ROUTES: readonly string[] = [
  'automations',
  'automations-journal',
  'automation-source',
  'automation-rule',
  'workflow-new',
  'workflow-edit',
  'people-contact-requisites',
]

/** Views of pages that stay at the simple level: «Операции» › «Налоги» and › «Бонусы» (owner answer 1; loyalty). */
export const ADVANCED_VIEWS: readonly GatedView[] = [
  { route: 'money-operations', key: 'view', value: 'taxes', tour: 'transactions-taxes' },
  { route: 'money-operations', key: 'view', value: 'bonuses', tour: 'transactions-bonuses' },
  { route: 'notifications', key: 'view', value: 'alerts', tour: 'notifications-alerts' },
]

export const ADVANCED_AREA: GatedArea = { routes: ADVANCED_ROUTES, views: ADVANCED_VIEWS }

/** Whether a location belongs to the advanced level only. */
export function isAdvancedLocation(name: unknown, query?: Parameters<typeof isAreaLocation>[2]): boolean {
  return isAreaLocation(ADVANCED_AREA, name, query)
}

/** The stored level; a vault with none stored (opened before the levels existed) reads as advanced. */
export function appLevelOf(stored: UiLevel | null | undefined): UiLevel {
  return stored ?? 'advanced'
}

/**
 * The interface level as the UI sees it. `known`: the vault settings have arrived; before that `level` is `null` and
 * `advanced` is `false`, so a row gated by the level is not drawn yet and the layout does not jump when it appears.
 */
export function useAppLevel() {
  const settings = useSettingsStore()
  const known = computed(() => settings.vault !== null)
  const level = computed<UiLevel | null>(() => (settings.vault ? appLevelOf(settings.vault.ui_level) : null))
  const advanced = computed(() => level.value === 'advanced')
  return { level, advanced, known }
}

/** Switch the level; nothing in the data changes. */
export function useAppLevelSwitch() {
  const settings = useSettingsStore()
  return useMutation({
    mutationFn: (level: UiLevel) => settings.updateVault({ ui_level: level }),
    meta: { success: 'settings.saved', error: 'settings.saveFailed' },
  })
}

/**
 * The same answer for a navigation guard, before any component asks: the settings are loaded if they are not yet. A
 * locked vault answers nothing: `null`, the unlock guard decides.
 */
export async function resolveAdvanced(): Promise<boolean | null> {
  const settings = useSettingsStore()
  try {
    if (!settings.vault) await settings.loadVault()
    return settings.vault ? appLevelOf(settings.vault.ui_level) === 'advanced' : null
  } catch {
    return null
  }
}
