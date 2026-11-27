<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { useSecurity } from '../model/use-security'
import AutolockRow from './parts/AutolockRow.vue'
import LevelsCard from './parts/LevelsCard.vue'
import QuickEntryRow from './parts/QuickEntryRow.vue'
import SettingsCard from './parts/SettingsCard.vue'
import SettingsRow from './parts/SettingsRow.vue'
import ChangePasswordDialog from './sheets/ChangePasswordDialog.vue'

/**
 * «Защита» (boards 394902 phone, 1037418 desktop): the level as one choice, then the autolock, the fingerprint entry
 * and the password; two columns on a desktop. The PIN change and the recovery code wait for their backend.
 */
const { t } = useI18n()
const security = useSecurity()
const passwordOpen = ref(false)
</script>

<template>
  <div class="grid items-start gap-4 lg:grid-cols-2 lg:gap-6" data-settings-security>
    <LevelsCard :title="t('settingsScreen.security.title')" />
    <div class="grid gap-3">
      <SettingsCard data-tour="settings-security-rows">
        <AutolockRow />
        <QuickEntryRow />
        <SettingsRow :label="t('settingsScreen.security.changePassword')" @click="passwordOpen = true" />
      </SettingsCard>
      <p v-if="security.level.value === 'crypto'" class="px-1 text-xs text-muted-foreground">
        {{ t('settingsScreen.security.cannotLower') }}
      </p>
    </div>
    <ChangePasswordDialog v-model:open="passwordOpen" />
  </div>
</template>
