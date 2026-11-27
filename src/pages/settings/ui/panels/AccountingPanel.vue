<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { useSettingsSummary } from '../../model/use-settings-summary'
import { useSourcesSummary } from '../../model/use-sources'
import SettingsCard from '../parts/SettingsCard.vue'
import SettingsRow from '../parts/SettingsRow.vue'

/**
 * «Учёт» (boards 394733, 1072002): categories (they lead to «Категории и правила», boards 528789, 994844), data
 * sources, notifications and taxes. Taxes are a later module, so that row only shows its value.
 */
const { t } = useI18n()
const summary = useSettingsSummary()
const sources = useSourcesSummary()
</script>

<template>
  <SettingsCard :title="t('settingsScreen.section.accounting')" data-tour="settings-accounting">
    <SettingsRow
      :label="t('settingsScreen.categories')"
      :value="summary.categoryCount.value"
      :to="{ name: 'money-categories' }"
      data-settings-categories
    />
    <SettingsRow :label="t('settingsScreen.sources')" :value="sources" :to="{ name: 'settings', query: { section: 'sources' } }" />
    <SettingsRow
      :label="t('settingsScreen.notifications')"
      :value="summary.notifications.value"
      :to="{ name: 'settings', query: { section: 'notifications' } }"
    />
    <SettingsRow fixed muted :label="t('settingsScreen.section.taxes')" :value="t('settingsScreen.off')" />
  </SettingsCard>
</template>
