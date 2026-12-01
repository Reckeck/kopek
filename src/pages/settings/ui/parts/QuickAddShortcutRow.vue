<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { useSettingsStore } from '@/shared/store/settings'

import QuickAddShortcutDialog from '../sheets/QuickAddShortcutDialog.vue'
import SettingsRow from './SettingsRow.vue'

/** «Быстрая операция ›»: the global key of «+ Операция» as the board writes it («Ctrl Alt N»), and the sheet that changes it. */
const { t } = useI18n()
const settings = useSettingsStore()
const open = ref(false)
const keys = computed(() => settings.app?.quick_add_shortcut?.split('+').join(' ') || t('settingsScreen.keyOff'))
</script>

<template>
  <SettingsRow :label="t('settingsScreen.keyQuickAdd')" :value="keys" data-tour="settings-quick-add" @click="open = true" />
  <QuickAddShortcutDialog v-model:open="open" />
</template>
