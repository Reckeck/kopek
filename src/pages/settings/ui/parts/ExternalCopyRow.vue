<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { useBackups } from '../../model/use-backups'
import ExternalCopyDialog from '../sheets/ExternalCopyDialog.vue'
import SettingsRow from './SettingsRow.vue'

/** «Внешняя копия ›» of the backups cards: where the vault is mirrored, and the dialog that turns it on or off. */
const { t } = useI18n()
const backups = useBackups()
const open = ref(false)
</script>

<template>
  <SettingsRow :label="t('settingsScreen.backups.external')" :value="backups.external.value" data-tour="settings-external-copy" @click="open = true" />
  <ExternalCopyDialog v-model:open="open" :status="backups.link.data.value" />
</template>
