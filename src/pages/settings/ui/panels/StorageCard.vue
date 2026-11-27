<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { useSettingsSummary } from '../../model/use-settings-summary'
import SettingsCard from '../parts/SettingsCard.vue'
import SettingsRow from '../parts/SettingsRow.vue'

/** «Хранилище» on a phone (board 394733): protection, backups and sync, each a screen of its own. */
const { t } = useI18n()
const summary = useSettingsSummary()
</script>

<template>
  <SettingsCard :title="t('settingsScreen.section.vault')" data-tour="settings-vault">
    <SettingsRow :label="t('settingsScreen.protection')" :value="summary.level.value" :to="{ name: 'settings-security' }" />
    <SettingsRow :label="t('settingsScreen.backups')" :value="summary.backup.value" :to="{ name: 'settings-backups' }" />
    <SettingsRow :label="t('settingsScreen.section.sync')" :value="summary.devices.value" :to="{ name: 'settings-sync' }" />
  </SettingsCard>
</template>
