<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { tourLocation } from '@/shared/lib/tour'

import { useQueryFlag } from '../../model/use-query-flag'
import { useSettingsSummary } from '../../model/use-settings-summary'
import SettingsCard from '../parts/SettingsCard.vue'
import SettingsRow from '../parts/SettingsRow.vue'
import SandboxDialog from '../sheets/SandboxDialog.vue'
import WhatsNewDialog from '../sheets/WhatsNewDialog.vue'

/**
 * «О приложении» (boards 394733, 1072890): the version with «Что нового», the help (the Home tour, board 418209)
 * and the sandbox.
 */
const { t } = useI18n()
const summary = useSettingsSummary()
const whatsNewOpen = ref(false)
const sandboxOpen = ref(false)
/** «Справка» and the palette open the news here: `?whatsNew=1`. */
useQueryFlag('whatsNew', () => (whatsNewOpen.value = true))
const homeTour = tourLocation('dashboard', null) ?? { name: 'dashboard' }
</script>

<template>
  <SettingsCard :title="t('settingsScreen.section.about')" data-tour="settings-about">
    <SettingsRow
      :label="t('settingsScreen.version', { version: summary.version.value })"
      :value="t('settingsScreen.whatsNew')"
      @click="whatsNewOpen = true"
    />
    <SettingsRow :label="t('settingsScreen.helpTours')" :to="homeTour" />
    <SettingsRow :label="t('settingsScreen.sandbox')" @click="sandboxOpen = true" />
    <WhatsNewDialog v-model:open="whatsNewOpen" :version="summary.version.value" />
    <SandboxDialog v-model:open="sandboxOpen" />
  </SettingsCard>
</template>
