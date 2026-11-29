<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { formatDate } from '@/shared/lib/format'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { InfoRow } from '@/shared/ui/info-row'
import { OptionPicker } from '@/shared/ui/option-picker'

import { addMonths } from '../../lib/deposit-close'
import { DEFAULT_TOPUP_MONTHS, TOPUP_MODES, topupModeOf, topupMonthsTo, topupUntil, type TopupMode } from '../../lib/deposit-topup'
import type { DepositTopupRowProps } from './deposit-topup-row.types'

/**
 * «Пополнение» of a term deposit (owner Q99): no limit, until a day (picked from the calendar like «Открыт», kept as
 * the whole months from it) or no top-ups after the opening day. The model is what the core keeps: `topup_months`.
 * The window never outlasts the term (Q106): the calendar stops at «Закрывается», the form's `error` shows under the day.
 */
const props = withDefaults(defineProps<DepositTopupRowProps>(), {
  id: 'deposit-topup-until',
  disabled: false,
  termMonths: null,
  error: undefined,
})
const months = defineModel<number | null>({ required: true })
const { t } = useI18n()

const until = computed(() => (props.openedAt ? topupUntil({ opened_at: props.openedAt, topup_months: months.value }) : null))
const options = computed(() =>
  TOPUP_MODES.map((value) => ({
    value,
    label: t(`depositTopup.mode.${value}`),
    hint: value === 'until' && topupModeOf(months.value) === 'until' && until.value ? t('depositTopup.until', { date: formatDate(until.value) }) : undefined,
  })),
)
const mode = computed({
  get: () => topupModeOf(months.value),
  set: (value: string) => {
    const next = value as TopupMode
    if (next === topupModeOf(months.value)) return
    months.value = next === 'any' ? null : next === 'none' ? 0 : DEFAULT_TOPUP_MONTHS
  },
})
const day = computed({
  get: () => until.value ?? '',
  set: (picked: string | null) => {
    if (picked && props.openedAt) months.value = topupMonthsTo(props.openedAt, picked)
  },
})
const closes = computed(() => (props.openedAt && props.termMonths ? addMonths(props.openedAt, props.termMonths) : undefined))
const hint = computed(() => (until.value ? t('depositTopup.until', { date: formatDate(until.value) }) : undefined))
</script>

<template>
  <div class="grid" data-deposit-topup>
    <InfoRow :label="t('depositTopup.label')" :info="t('depositTopup.info')">
      <OptionPicker v-model="mode" variant="row" label="" :title="t('depositTopup.label')" :options="options" :disabled="props.disabled" />
    </InfoRow>
    <InfoRow
      v-if="mode === 'until'"
      :label="t('depositTopup.untilLabel')"
      :for="props.id"
      :data-invalid="props.error ? true : undefined"
      data-deposit-topup-until
    >
      <DateTimePicker
        :id="props.id"
        v-model="day"
        row-label=""
        :row-hint="hint"
        :min="props.openedAt || undefined"
        :max="closes"
        :invalid="Boolean(props.error)"
        :disabled="!props.openedAt || props.disabled"
      />
    </InfoRow>
    <p v-if="mode === 'until' && props.error" class="pt-1 text-xs text-destructive" role="alert" data-deposit-topup-error>{{ props.error }}</p>
  </div>
</template>
