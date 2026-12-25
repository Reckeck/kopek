<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import SettingsCard from './SettingsCard.vue'
import SettingsRow from './SettingsRow.vue'

/** «Developer» on the device panel: the entry to the vault browser. Loaded only in a development build (`__DEV_TOOLS__`). */
const { t } = useI18n()
</script>

<template>
  <SettingsCard :title="t('vaultBrowser.settingsTitle')" data-settings-dev>
    <SettingsRow :label="t('vaultBrowser.settingsLink')" :to="{ name: 'vault-browser' }" data-settings-vault-browser />
  </SettingsCard>
</template>
