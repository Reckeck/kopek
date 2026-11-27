<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { SwitchRow } from '@/shared/ui/switch-row'

import { useSecurity } from '../../model/use-security'
import BiometricDialog from '../sheets/BiometricDialog.vue'

/**
 * «Вход по отпечатку» (board 394902): on asks for the password once (`BiometricDialog`), off unbinds at once.
 * Without the hardware the switch stays off and says why.
 */
const { t } = useI18n()
const security = useSecurity()
const confirmOpen = ref(false)
const unavailable = computed(() => security.biometric.value === 'unavailable')
const enabled = computed({
  get: () => security.biometric.value === 'enabled',
  set: (on: boolean) => {
    if (on) confirmOpen.value = true
    else security.biometricOff.mutate()
  },
})
</script>

<template>
  <div class="py-2">
    <SwitchRow
      id="settings-biometric"
      v-model="enabled"
      plain
      :label="t('settingsScreen.security.biometric')"
      :hint="unavailable ? t('settingsScreen.security.biometricUnavailable') : undefined"
      :disabled="unavailable"
      label-class="text-base font-medium"
    />
    <BiometricDialog v-model:open="confirmOpen" />
  </div>
</template>
