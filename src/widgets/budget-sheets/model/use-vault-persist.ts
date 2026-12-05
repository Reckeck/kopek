import { notify } from '@/shared/lib/notify'
import { useSettingsStore } from '@/shared/store/settings'

/** Save a patch of the vault's settings; a failure says so and reloads what is stored. */
export function useVaultPersist() {
  const settings = useSettingsStore()
  return async function persist(patch: Partial<Settings>) {
    try {
      await settings.updateVault(patch)
      notify.saved()
    } catch (err) {
      notify.error(err, 'settings.saveFailed')
      await settings.loadVault().catch(() => undefined)
    }
  }
}
