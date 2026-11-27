<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMutation } from '@tanstack/vue-query'

import { useSettingsStore } from '@/shared/store/settings'
import { SectionState } from '@/shared/ui/section-state'
import { SwitchRow } from '@/shared/ui/switch-row'

import { fullConfig, NOTICE_GROUPS, type NoticeRow, rowEnabled, switchRow } from '../lib/notifications'
import SettingsCard from './parts/SettingsCard.vue'

/**
 * «Уведомления» (boards 397321 phone, 1039771 desktop): «О деньгах», «О капитале» and the rest, a switch each.
 * A switch turns all the categories behind its row; security stays on.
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
/** «О деньгах» on the left, «О капитале» over the rest on the right (board 1039771); one column on a phone. */
const columns = [NOTICE_GROUPS.slice(0, 1), NOTICE_GROUPS.slice(1)]
const toggle = (row: NoticeRow, on: boolean) => save.mutate(switchRow(row, config.value, on))
</script>

<template>
  <SectionState :loading="!settings.vault && !settings.vaultFailed" :error="settings.vaultFailed" skeleton="list" @retry="settings.loadVault()">
    <div class="grid items-start gap-4 lg:grid-cols-2 lg:gap-6" data-settings-notifications data-tour="settings-notifications">
      <div v-for="(column, at) in columns" :key="at" class="grid gap-4 lg:gap-6">
        <SettingsCard
          v-for="group in column"
          :key="group.id"
          :title="group.id === 'other' ? undefined : t(`settingsScreen.notify.${group.id}`)"
        >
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
        </SettingsCard>
      </div>
    </div>
  </SectionState>
</template>
