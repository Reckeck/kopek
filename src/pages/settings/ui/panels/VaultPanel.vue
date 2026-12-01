<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'

import { useBackups } from '../../model/use-backups'
import { useSecurity } from '../../model/use-security'
import AutolockRow from '../parts/AutolockRow.vue'
import LevelsCard from '../parts/LevelsCard.vue'
import PasswordRows from '../parts/PasswordRows.vue'
import SettingsCard from '../parts/SettingsCard.vue'
import SettingsRow from '../parts/SettingsRow.vue'

/**
 * «Хранилище» on a desktop (board 396344): «Защита» — the levels, the autolock, the quick entry and the password — over
 * «Резервные копии» with «Сделать сейчас ›», the last copy and the external one.
 */
const { t } = useI18n()
const security = useSecurity()
const backups = useBackups()

const quickEntry = computed(() => {
  const state = security.biometric.value
  if (state === 'unavailable') return t('settingsScreen.security.biometricUnavailable')
  if (state === 'password_required') return t('settingsScreen.security.biometricPassword')
  return t(`settingsScreen.security.biometric${state === 'enabled' ? 'Enabled' : 'Available'}`)
})
</script>

<template>
  <div class="grid gap-6">
    <LevelsCard :title="t('settingsScreen.protection')">
      <AutolockRow />
      <SettingsRow :label="t('settingsScreen.security.quickEntry')" :value="quickEntry" muted :to="{ name: 'settings', query: { section: 'security' } }" />
      <PasswordRows />
    </LevelsCard>
    <SettingsCard :title="t('settingsScreen.backups')" data-tour="settings-backups">
      <template #action>
        <Button
          variant="ghost"
          size="sm"
          class="-mr-2 gap-1 text-sm font-normal"
          :loading="backups.create.isPending.value"
          @click="backups.create.mutate()"
        >
          {{ t('settingsScreen.backups.nowShort') }}
          <ChevronRight class="size-4" />
        </Button>
      </template>
      <SettingsRow
        :label="t('settingsScreen.backups.last')"
        :value="backups.last.value ? backups.when(backups.last.value.modified_at) : t('settingsScreen.backupsNone')"
        :to="{ name: 'settings', query: { section: 'backups' } }"
      />
      <SettingsRow fixed :label="t('settingsScreen.backups.external')" :value="backups.external.value" />
    </SettingsCard>
  </div>
</template>
