<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { useSecurity } from '../model/use-security'
import AutolockRow from './parts/AutolockRow.vue'
import LevelsCard from './parts/LevelsCard.vue'
import PasswordRows from './parts/PasswordRows.vue'
import QuickEntryRow from './parts/QuickEntryRow.vue'
import SettingsCard from './parts/SettingsCard.vue'

/**
 * «Защита» (boards 394902 phone, 1037418 desktop): the level as one choice, then the autolock, the fingerprint entry
 * and the password (set, change, remove); two columns on a desktop. The PIN change and the recovery code wait for their backend.
 */
const { t } = useI18n()
const security = useSecurity()
</script>

<template>
  <div class="grid items-start gap-4 lg:gap-6" data-settings-security>
    <LevelsCard :title="t('settingsScreen.security.title')" />
    <div class="grid gap-3">
      <SettingsCard data-tour="settings-security-rows">
        <AutolockRow />
        <QuickEntryRow />
        <PasswordRows />
      </SettingsCard>
      <p v-if="security.level.value === 'crypto'" class="px-1 text-xs text-muted-foreground">
        {{ t('settingsScreen.security.cannotLower') }}
      </p>
    </div>
  </div>
</template>
