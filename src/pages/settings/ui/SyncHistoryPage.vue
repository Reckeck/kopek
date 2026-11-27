<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, TriangleAlert, X } from 'lucide-vue-next'

import { dayWord } from '@/shared/lib/day-time'
import { TIME_CYCLE, dateFormat, numberFormat, pluralForm } from '@/shared/lib/format'
import { useVaultStore } from '@/shared/store/vault'
import { Card } from '@/shared/ui/card'
import { ListRow } from '@/shared/ui/list-row'
import { SectionState } from '@/shared/ui/section-state'

import { byDay } from '../lib/sync'
import { useSyncScreen } from '../model/use-sync-screen'
import SettingsCard from './parts/SettingsCard.vue'

/**
 * «История синхронизации» (boards 417940 phone, 1041375 desktop): when it last synced over how many devices and the
 * data version, then the journal by day — each line its time and device, what came or went, a mark for its outcome.
 */
const { t, locale } = useI18n()
const vault = useVaultStore()
const sync = useSyncScreen()

const deviceCount = computed(() => {
  const count = sync.devices.value.length
  return t(`settingsScreen.devices.${pluralForm(count, locale.value)}`, { count })
})
const when = computed(() => (sync.last.value ? sync.ago(sync.last.value, sync.now.value) : t('settingsScreen.sync.never')))
const dayTitle = (day: string) => {
  const word = dayWord(new Date(`${day}T12:00:00`), locale.value)
  return word.charAt(0).toUpperCase() + word.slice(1)
}
const time = (iso: string) => dateFormat({ hour: '2-digit', minute: '2-digit', hourCycle: TIME_CYCLE }, locale.value).format(new Date(iso))
const days = computed(() => byDay(sync.journal.value))
const ICON = { failed: X, declined: TriangleAlert } as const
const iconOf = (row: { tone: string; outcome: string }) =>
  row.tone === 'text-destructive' ? ICON.failed : row.tone === 'text-muted-foreground' ? ICON.declined : Check
</script>

<template>
  <div class="grid items-start gap-4 lg:grid-cols-2 lg:gap-6" data-settings-sync-history>
    <Card class="grid gap-1 bg-success-soft" data-tour="settings-sync-history">
      <p class="text-sm text-muted-foreground">{{ t('settingsScreen.history.title') }}</p>
      <p class="text-3xl font-medium">{{ when }}</p>
      <p class="text-sm text-muted-foreground">
        {{ t('settingsScreen.history.devicesVersion', { devices: deviceCount, version: numberFormat({}, locale).format(vault.info?.doc_version ?? 0) }) }}
      </p>
    </Card>
    <div class="grid gap-4">
      <SectionState :empty="days.length === 0" :empty-title="t('settingsScreen.history.empty')" compact>
        <SettingsCard v-for="group in days" :key="group.day" :title="dayTitle(group.day)">
          <ListRow
            v-for="row in group.rows"
            :key="row.id"
            size="large"
            :icon="iconOf(row)"
            :title="`${time(row.at)} · ${row.device}`"
            :subtitle="`${row.what} · ${row.outcome}`"
          />
        </SettingsCard>
      </SectionState>
    </div>
  </div>
</template>
