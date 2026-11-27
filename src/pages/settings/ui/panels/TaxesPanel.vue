<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import SettingsCard from '../parts/SettingsCard.vue'
import SettingsRow from '../parts/SettingsRow.vue'

/** «Налоги и отчётность» (board 765607 «выключено»): the module is a later task, so the section only says it is off. */
const { t } = useI18n()
</script>

<template>
  <SettingsCard :title="t('settingsScreen.section.taxes')" data-tour="settings-taxes">
    <SettingsRow fixed muted :label="t('settingsScreen.section.taxes')" :value="t('settingsScreen.off')" />
    <p class="py-3 text-sm text-muted-foreground">{{ t('settingsScreen.taxesOffHint') }}</p>
  </SettingsCard>
</template>
