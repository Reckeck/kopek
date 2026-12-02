<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { useTaxBoard, useTaxSettings, useUpdateTaxSettings } from '@/features/tax-settings-edit'
import { useScreenTitle } from '@/shared/lib/page-title'
import { Card } from '@/shared/ui/card'
import { PageColumn } from '@/shared/ui/page-container'
import { SectionState } from '@/shared/ui/section-state'
import { SwitchRow } from '@/shared/ui/switch-row'

import { calendarYears } from '../lib/tax-calendar'
import TaxCalendarRow from './TaxCalendarRow.vue'

/**
 * «Сроки» (board «Tax calendar», T131): the year's deadlines and the declaration grouped by the year they fall in, each
 * paid, not needed, set aside or short; «Напоминать» is the settings' switch. The month view and «Показывать в календаре
 * платежей» wait for the payments calendar (T135).
 */
const { t } = useI18n()
useScreenTitle(() => t('taxCalendar.title'))
const settings = useTaxSettings()
const on = computed(() => {
  const value = settings.data.value?.settings
  return Boolean(value?.enabled && (value.regime !== 'none' || value.personal.crypto))
})
const board = useTaxBoard(on)
const update = useUpdateTaxSettings()
const declaration = computed(() => {
  const view = settings.data.value
  const data = board.data.value
  if (!(view && data?.regime.startsWith('usn'))) return null
  const due = view.values.declaration_due
  return `${due.next_year ? data.year + 1 : data.year}-${String(due.month).padStart(2, '0')}-${String(due.day).padStart(2, '0')}`
})
const years = computed(() => {
  const data = board.data.value
  if (!data) return []
  const setAside = data.reserve.enabled ? Number(data.reserve.set_aside) : 0
  return calendarYears(data.deadlines, declaration.value, setAside, data.as_of)
})
</script>

<template>
  <PageColumn data-tax-calendar>
    <SectionState :loading="board.isPending.value && on" :error="board.error.value" skeleton="report" @retry="board.refetch()">
      <Card v-for="group in years" :key="group.year" flush class="overflow-hidden" :data-tax-calendar-year="group.year" data-tour="tax-calendar">
        <h3 class="px-4 pt-4 pb-2 text-base font-medium">{{ group.year }}</h3>
        <div class="divide-y divide-border">
          <TaxCalendarRow v-for="line in group.lines" :key="line.key" :line="line" :year="board.data.value?.year ?? Number(group.year)" />
        </div>
      </Card>
      <p v-if="board.data.value && !years.length" class="text-sm text-muted-foreground">{{ t('taxBoard.noDeadlines') }}</p>
    </SectionState>
    <Card v-if="settings.data.value" flush class="px-4 py-3">
      <SwitchRow
        id="tax-calendar-remind"
        plain
        :model-value="settings.data.value.settings.remind"
        :disabled="update.isPending.value"
        :label="t('taxSettings.remind.switch')"
        :hint="t('taxSettings.remind.hint')"
        label-class="text-base font-medium"
        @update:model-value="(remind: boolean) => update.mutate({ remind })"
      />
    </Card>
    <p class="text-xs text-muted-foreground">{{ t('taxCalendar.footnote') }}</p>
  </PageColumn>
</template>
