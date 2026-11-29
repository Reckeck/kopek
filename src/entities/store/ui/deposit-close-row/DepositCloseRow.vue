<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { InfoRow } from '@/shared/ui/info-row'

import { addMonths, QUICK_TERMS, termInText, termMonthsBetween } from '../../lib/deposit-close'
import type { DepositCloseRowProps } from './deposit-close-row.types'

/**
 * «Закрывается» of a term deposit (owner Q95, «Сделай календарём»): the day it closes picked from the calendar like
 * «Открыт», never before it, with the term under the day («через 1 год 3 мес.») and the quick terms 3 / 6 / 12 / 24
 * months above the calendar. The model is what the core keeps: the whole months from «Открыт», as typed text.
 */
const props = withDefaults(defineProps<DepositCloseRowProps>(), { id: 'deposit-closes', invalid: false })
const months = defineModel<string>({ required: true })
const { t, locale } = useI18n()

const count = computed(() => Number(months.value) || 0)
const closes = computed({
  get: () => (props.openedAt && count.value > 0 ? addMonths(props.openedAt, count.value) : ''),
  set: (day: string | null) => {
    months.value = day && props.openedAt ? String(termMonthsBetween(props.openedAt, day)) : ''
  },
})
const hint = computed(() => (count.value > 0 ? termInText(count.value, t, locale.value) : undefined))
const presets = computed(() =>
  props.openedAt ? QUICK_TERMS.map((term) => ({ label: t('invest.monthsN', { n: term }), value: addMonths(props.openedAt, term) })) : [],
)
</script>

<template>
  <InfoRow :label="t('depositClose.label')" :info="t('depositClose.info')" :for="props.id" data-deposit-closes>
    <DateTimePicker
      :id="props.id"
      v-model="closes"
      row-label=""
      :row-hint="hint"
      :presets="presets"
      :min="props.openedAt || undefined"
      :disabled="!props.openedAt"
      :invalid="props.invalid"
    />
  </InfoRow>
</template>
