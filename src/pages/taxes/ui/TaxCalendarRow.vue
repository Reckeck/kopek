<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { CalendarDays, Check, FileText, Percent } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { formatDayMonth, pluralForm } from '@/shared/lib/format'
import { IconBadge } from '@/shared/ui/icon-badge'

import type { CalendarLine } from '../lib/tax-calendar'

/** A deadline on «Сроки» (board «Tax calendar»): what is due, when, and how it stands. */
const props = defineProps<{ line: CalendarLine; year: number }>()
const { t, locale } = useI18n()
const PERIODS = ['', 'I', 'II', 'III']
const title = computed(() => {
  const { kind, part } = props.line
  if (kind === 'usn_advance') return t(`taxCalendar.advance.${part ?? 1}`)
  if (kind === 'usn_year') return t('taxCalendar.year', { year: props.year })
  if (kind === 'contributions_extra') return t('taxCalendar.extra', { year: props.year })
  if (kind === 'declaration') return t('taxCalendar.declaration', { year: props.year })
  if (kind === 'personal_filing') return t('taxCalendar.personalFiling', { year: props.year })
  if (kind === 'personal_payment') return t('taxCalendar.personalPayment', { year: props.year })
  if (kind === 'npd_month') return t('taxCalendar.npd', { part: PERIODS[part ?? 0] ?? part })
  return t('taxCalendar.fixed')
})
const icon = computed(() => {
  if (props.line.state === 'paid' || props.line.state === 'none') return Check
  if (props.line.kind === 'declaration' || props.line.kind === 'personal_filing') return FileText
  return props.line.kind === 'contributions_fixed' ? CalendarDays : Percent
})
const sub = computed(() => {
  const date = formatDayMonth(props.line.date)
  const { days, state } = props.line
  if (state === 'filing') return `${date} · ${t('taxCalendar.filing')}`
  if (state === 'none') return `${date} · ${t('taxCalendar.covered')}`
  if (state !== 'paid' && days >= 0 && days <= 60) return `${date} · ${t(`taxBoard.inDays.${pluralForm(days, locale.value)}`, { count: days })}`
  return date
})
</script>

<template>
  <div class="flex items-center gap-3 px-4 py-3" :data-tax-calendar-line="line.kind" :data-tax-calendar-state="line.state">
    <IconBadge :icon="icon" />
    <span class="grid min-w-0 flex-1 gap-0.5">
      <span class="text-base font-medium">{{ title }}</span>
      <span class="text-sm text-muted-foreground">{{ sub }}</span>
    </span>
    <span v-if="line.state !== 'filing'" class="grid shrink-0 justify-items-end gap-0.5 text-right">
      <Money
        :amount="line.amount"
        currency="rub"
        :decimals="0"
        class="font-medium"
        :class="{ 'text-success': line.state === 'paid', 'text-destructive': line.state === 'short' || line.state === 'overdue' }"
      />
      <span class="text-xs text-muted-foreground">{{ t(`taxCalendar.state.${line.state}`) }}</span>
    </span>
  </div>
</template>
