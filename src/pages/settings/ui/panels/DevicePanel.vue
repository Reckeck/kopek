<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { useSettingsStore } from '@/shared/store/settings'

import SettingsCard from '../parts/SettingsCard.vue'
import SettingsRow from '../parts/SettingsRow.vue'

/** «Устройство» (board 1072636): the keys — the global «new operation» shortcut and the search. */
const { t } = useI18n()
const settings = useSettingsStore()
/** `Ctrl+Alt+N` as the board writes it: «Ctrl Alt N». */
const quickAdd = computed(() => settings.app?.quick_add_shortcut?.split('+').join(' ') || t('settingsScreen.keyOff'))
</script>

<template>
  <SettingsCard :title="t('settingsScreen.keys')" data-tour="settings-device">
    <SettingsRow fixed :label="t('settingsScreen.keyQuickAdd')" :value="quickAdd" />
    <SettingsRow fixed :label="t('settingsScreen.keySearch')" value="Ctrl K" />
  </SettingsCard>
</template>
