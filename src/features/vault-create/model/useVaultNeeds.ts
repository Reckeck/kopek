import { reactive } from 'vue'

import type { ModuleEntryId } from '@/shared/ui/module-row'

/** What the third step «Что нужно» asks: the level and which modules to turn on; the defaults are the simple level, all modules off. */
export function useVaultNeeds() {
  const needs = reactive<{ level: UiLevel; modules: Record<ModuleEntryId, boolean> }>({
    level: 'simple',
    modules: { crypto: false, business: false, property: false },
  })

  function reset() {
    needs.level = 'simple'
    needs.modules = { crypto: false, business: false, property: false }
  }

  /** The vault settings the answers become, written right after the vault is created. */
  function settingsPatch(): Partial<Settings> {
    return {
      ui_level: needs.level,
      crypto_module_off: !needs.modules.crypto,
      business_module_off: !needs.modules.business,
      property_module_off: !needs.modules.property,
    }
  }

  return { needs, reset, settingsPatch }
}
