import { computed } from 'vue'
import { useMutation } from '@tanstack/vue-query'

import { type GatedArea, type GatedView, isAreaLocation } from '@/shared/lib/gated-area'
import { useSettingsStore } from '@/shared/store/settings'

/** The modules switched by a vault setting; the crypto module has its own rule (`crypto-module.ts`). */
export type ModuleName = 'business' | 'property'

/**
 * «Бизнес»: the tax board and its sub-screens (calendar, reserve, export, «3-НДФЛ · пакет», foreign accounts) and the
 * documents with their templates. «Операции» › «Налоги» is the advanced level's, not the module's (owner answer 1).
 */
export const BUSINESS_MODULE_ROUTES: readonly string[] = [
  'money-taxes',
  'money-tax-calendar',
  'money-tax-reserve',
  'money-tax-export',
  'money-tax-personal',
  'money-tax-foreign',
  'documents',
  'document-templates',
  'document-template',
  'document',
]
export const BUSINESS_MODULE_VIEWS: readonly GatedView[] = []

/**
 * «Имущество»: the utilities and meter readings are «Регулярные» › `?view=utilities`. Vehicles, property and
 * revaluation are an account's own screens (`wallet`), data that stays reachable (D2); only their creation is gated.
 */
export const PROPERTY_MODULE_ROUTES: readonly string[] = []
export const PROPERTY_MODULE_VIEWS: readonly GatedView[] = [
  { route: 'money-upcoming', key: 'view', value: 'utilities', tour: 'money-utilities' },
]

export const MODULE_AREAS: Record<ModuleName, GatedArea> = {
  business: { routes: BUSINESS_MODULE_ROUTES, views: BUSINESS_MODULE_VIEWS },
  property: { routes: PROPERTY_MODULE_ROUTES, views: PROPERTY_MODULE_VIEWS },
}

/** The vault setting that switches each module off. */
const OFF_FIELD = {
  business: 'business_module_off',
  property: 'property_module_off',
} as const satisfies Record<ModuleName, keyof Settings>

/** The module a location belongs to, if any. */
export function moduleOfLocation(name: unknown, query?: Parameters<typeof isAreaLocation>[2]): ModuleName | null {
  const modules = Object.keys(MODULE_AREAS) as ModuleName[]
  return modules.find((module) => isAreaLocation(MODULE_AREAS[module], name, query)) ?? null
}

/** A module is on once the settings have arrived and it is not switched off; before that it reads as off. */
export function moduleOn(module: ModuleName, vault: Settings | null | undefined): boolean {
  return !!vault && vault[OFF_FIELD[module]] !== true
}

/**
 * A module as the UI sees it. `known`: the vault settings have arrived; before that `on` is `false`, which must not
 * flash an «off» explain screen or a hole where the rows will come (rule 17): gated rows wait for `known`.
 */
export function useModule(module: ModuleName) {
  const settings = useSettingsStore()
  const on = computed(() => moduleOn(module, settings.vault))
  const known = computed(() => settings.vault !== null)
  return { on, known }
}

/** Switch a module on (`true`) or off; its data stays either way. */
export function useModuleSwitch(module: ModuleName) {
  const settings = useSettingsStore()
  return useMutation({
    mutationFn: (on: boolean) => settings.updateVault({ [OFF_FIELD[module]]: !on }),
    meta: { success: 'settings.saved', error: 'settings.saveFailed' },
  })
}

/** The same answer for a navigation guard: the settings are loaded if they are not yet; a locked vault answers `null`. */
export async function resolveModule(module: ModuleName): Promise<boolean | null> {
  const settings = useSettingsStore()
  try {
    if (!settings.vault) await settings.loadVault()
    return settings.vault ? moduleOn(module, settings.vault) : null
  } catch {
    return null
  }
}
