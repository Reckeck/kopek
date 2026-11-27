import { computed } from 'vue'
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { SECURITY_STATE_QUERY_KEY, useSecurityState } from '@/shared/api/security-state'
import { useSettingsStore } from '@/shared/store/settings'

import { AUTOLOCK_NEVER, autolockChoice } from '../lib/autolock'

/**
 * «Защита» (boards 394902, 1037418): the level, the autolock, the quick entry by fingerprint and the password.
 * Every change reads the security state again, so the level card and the rows stay in step.
 */
export function useSecurity() {
  const settings = useSettingsStore()
  const queryClient = useQueryClient()
  const state = useSecurityState()
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: [SECURITY_STATE_QUERY_KEY] })
    void queryClient.invalidateQueries({ queryKey: ['biometric-state'] })
  }

  const level = computed(() => state.data.value?.level ?? null)
  /** Exchange keys on the device: the lock cannot be turned off. */
  const keysHere = computed(() => state.data.value?.has_device_keys ?? false)
  const autolock = computed<AutolockSettings>(
    () => state.data.value?.autolock ?? settings.app?.autolock ?? { enabled: true, minutes: 15 },
  )
  const autolockValue = computed(() => autolockChoice(autolock.value))
  const biometric = computed<BiometricState>(() => state.data.value?.biometric ?? 'unavailable')

  const setAutolock = useMutation({
    mutationFn: (choice: string) => {
      const input: AutolockSettings =
        choice === AUTOLOCK_NEVER
          ? { enabled: false, minutes: autolock.value.minutes }
          : { enabled: true, minutes: Number(choice) }
      return call<AutolockSettings>('set_autolock', { input })
    },
    onSuccess: (data) => {
      if (settings.app) settings.app = { ...settings.app, autolock: data }
    },
    onSettled: refresh,
    meta: { success: 'autolock.saved', error: 'autolock.saveFailed' },
  })

  const biometricOn = useMutation({
    mutationFn: (password: string) => call<BiometricState>('biometric_enable', { input: { password } }),
    onSettled: refresh,
    meta: { success: 'settingsScreen.security.biometricOn', error: 'settingsScreen.security.biometricFailed' },
  })
  const biometricOff = useMutation({
    mutationFn: () => call<BiometricState>('biometric_disable'),
    onSettled: refresh,
    meta: { success: 'settingsScreen.security.biometricOff', error: 'settings.saveFailed' },
  })

  const changePassword = useMutation({
    mutationFn: (input: ChangePasswordInput) => call<null>('change_password', { input }),
    meta: { success: 'vault.password.changed', error: 'vault.password.failed' },
  })

  return {
    state,
    level,
    keysHere,
    autolock,
    autolockValue,
    biometric,
    setAutolock,
    biometricOn,
    biometricOff,
    changePassword,
    refresh,
  }
}
