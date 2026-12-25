<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMutation } from '@tanstack/vue-query'

import { fullConfig, NOTICE_GROUPS, type NoticeRow, rowEnabled, switchRow } from '@/shared/lib/notice-categories'
import { useSettingsStore } from '@/shared/store/settings'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'
import { SwitchRow } from '@/shared/ui/switch-row'

import NoticeDelivery from './NoticeDelivery.vue'

/**
 * What to notify about (boards 397321 phone, 1039771 desktop; the `settings` view of «Уведомления» since soon-notices B):
 * «О деньгах», «О капитале» and the rest, a switch each. A switch turns all the categories behind its row; security stays on.
 */
const { t } = useI18n()
const settings = useSettingsStore()
const config = computed(() => fullConfig(settings.vault?.notifications.categories ?? []))

const save = useMutation({
  mutationFn: (categories: NoticeCategoryCfg[]) => {
    const current = settings.vault?.notifications
    if (!current) return Promise.resolve()
    return settings.updateVault({ notifications: { ...current, categories } })
  },
  meta: { success: 'settings.saved', error: 'settings.saveFailed' },
})
/** «О деньгах», then «О капитале» and the rest: one column. */
const columns = [NOTICE_GROUPS.slice(0, 1), NOTICE_GROUPS.slice(1)]
const toggle = (row: NoticeRow, on: boolean) => save.mutate(switchRow(row, config.value, on))
</script>

<template>
  <SectionState :loading="!settings.vault && !settings.vaultFailed" :error="settings.vaultFailed" skeleton="list" @retry="settings.loadVault()">
    <div class="grid items-start gap-4 lg:gap-6" data-settings-notifications data-tour="settings-notifications">
      <NoticeDelivery />
      <div v-for="(column, at) in columns" :key="at" class="grid gap-4 lg:gap-6">
        <Card v-for="group in column" :key="group.id" flush class="overflow-hidden px-4 pb-1" :class="group.id === 'other' && 'pt-1'">
          <h3 v-if="group.id !== 'other'" class="truncate pt-4 pb-1 text-base font-medium">{{ t(`settingsScreen.notify.${group.id}`) }}</h3>
          <div class="flex flex-col divide-y divide-border">
          <div v-for="row in group.rows" :key="row.id" class="py-2 [&_[role=switch]:disabled]:opacity-100">
            <SwitchRow
              :id="`settings-notify-${row.id}`"
              plain
              :model-value="row.fixed || rowEnabled(row, config)"
              :disabled="row.fixed"
              :label="t(`settingsScreen.notify.${row.id}`)"
              :hint="row.hint ? t(`settingsScreen.notify.${row.id}Hint`) : undefined"
              label-class="text-base font-medium"
              @update:model-value="(on: boolean) => toggle(row, on)"
            />
          </div>
          </div>
        </Card>
      </div>
    </div>
  </SectionState>
</template>
