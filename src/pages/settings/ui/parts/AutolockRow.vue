<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { pluralForm } from '@/shared/lib/format'

import { useSecurity } from '../../model/use-security'
import AutolockDialog from '../sheets/AutolockDialog.vue'
import SettingsRow from './SettingsRow.vue'

/** «Автоблокировка — через 5 минут ›» (boards 394902, 396344): the row and its sheet. */
const { t, locale } = useI18n()
const security = useSecurity()
const open = ref(false)
const value = computed(() => {
  const lock = security.autolock.value
  if (!lock.enabled) return t('settingsScreen.autolock.valueNever')
  if (lock.minutes === 0) return t('settingsScreen.autolock.valueOnHide')
  return t(`settingsScreen.autolock.value.${pluralForm(lock.minutes, locale.value)}`, { count: lock.minutes })
})
</script>

<template>
  <SettingsRow :label="t('settingsScreen.security.autolock')" :value="value" data-settings-autolock-row @click="open = true" />
  <AutolockDialog v-model:open="open" />
</template>
