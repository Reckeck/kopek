<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight, FileText } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { ListRow } from '@/shared/ui/list-row'
import { SectionState } from '@/shared/ui/section-state'

import { useBackups } from '../model/use-backups'
import SettingsCard from './parts/SettingsCard.vue'
import ExternalCopyRow from './parts/ExternalCopyRow.vue'
import RestoreDialog from './sheets/RestoreDialog.vue'

/**
 * «Резервные копии» (boards 395663 phone, 1038191 desktop): the last copy and «Сделать копию сейчас», the external
 * copy, then every copy newest first; a copy opens «Восстановить копию?» (board 395799).
 */
const { t } = useI18n()
const backups = useBackups()
const picked = ref<VaultBackup | null>(null)
const restoreOpen = ref(false)
function pick(backup: VaultBackup) {
  picked.value = backup
  restoreOpen.value = true
}
</script>

<template>
  <div class="grid items-start gap-4 lg:gap-6" data-settings-backups>
    <div class="grid gap-4">
      <Card class="grid gap-1" data-tour="settings-backups-last">
        <p class="text-sm text-muted-foreground">{{ t('settingsScreen.backups.lastCopy') }}</p>
        <p class="text-3xl font-medium">{{ backups.last.value ? backups.when(backups.last.value.modified_at) : t('settingsScreen.backupsNone') }}</p>
        <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <p class="min-w-0 text-sm text-muted-foreground">{{ backups.summary.value }}</p>
          <Button variant="outline" class="shrink-0 bg-card" :loading="backups.create.isPending.value" @click="backups.create.mutate()">
            {{ t('settingsScreen.backups.now') }}
          </Button>
        </div>
      </Card>
      <SettingsCard>
        <ExternalCopyRow />
      </SettingsCard>
    </div>
    <SettingsCard :title="t('settingsScreen.backups.copies')">
      <SectionState
        :loading="backups.backups.isPending.value"
        :error="backups.backups.error.value"
        :empty="backups.list.value.length === 0"
        :empty-title="t('settingsScreen.backups.empty')"
        compact
        skeleton="list"
        @retry="backups.backups.refetch()"
      >
        <div class="-mx-4 flex flex-col divide-y divide-border">
          <Button
            v-for="backup in backups.list.value"
            :key="backup.name"
            variant="ghost"
            size="block"
            class="rounded-none px-4"
            data-settings-backup
            @click="pick(backup)"
          >
            <ListRow class="w-full" size="large" :icon="FileText" :title="backups.when(backup.modified_at)" :subtitle="backups.size(backup.size_bytes)">
              <template #value><ChevronRight class="size-4.5 text-muted-foreground" /></template>
            </ListRow>
          </Button>
        </div>
      </SectionState>
    </SettingsCard>
    <RestoreDialog v-model:open="restoreOpen" :backup="picked" />
  </div>
</template>
