<script setup lang="ts">
import { computed } from 'vue'
import { ChevronRight } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'

import { formatDayMonth, formatDayMonthShort, formatMoney } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'

import { advanceDates, taxDateIso } from '../../lib/tax-dates'
import SettingsCard from './SettingsCard.vue'
import SettingsRow from './SettingsRow.vue'

/**
 * «Взносы и сроки · год» (board «Taxes setup — USN 6»): the contributions and the УСН deadlines of the year. Every
 * row opens «Ставки и сроки»; while the year is not confirmed the values are marked as an example.
 */
const props = defineProps<{ view: TaxSettingsView }>()
const emit = defineEmits<{ rates: [] }>()
const { t } = useI18n()

const values = computed(() => props.view.values)
const year = computed(() => props.view.year)
// money: plain — settings row values: the year's contributions and threshold in roubles
const rub = (value: string) => formatMoney(value, { currency: 'rub', decimals: 0 })
const extraDate = computed(() => {
  const iso = taxDateIso(values.value.extra_due, year.value)
  return `${formatDayMonth(iso)} ${iso.slice(0, 4)}`
})
const advances = computed(() =>
  advanceDates(values.value.advance_day, year.value)
    .map((iso) => formatDayMonthShort(iso))
    .join(' · '),
)
const declaration = computed(() => {
  const filed = taxDateIso(values.value.declaration_due, year.value)
  const paid = taxDateIso(values.value.tax_due, year.value)
  return filed.slice(5, 7) === paid.slice(5, 7)
    ? t('taxSettings.year.sameMonth', { first: Number(filed.slice(8)), second: formatDayMonth(paid) })
    : `${formatDayMonth(filed)} · ${formatDayMonth(paid)}`
})
</script>

<template>
  <SettingsCard :title="t('taxSettings.year.title', { year })" data-settings-tax-year>
    <template #action>
      <Button variant="ghost" size="sm" class="-me-2 gap-1 text-muted-foreground" @click="emit('rates')">
        {{ t('taxSettings.change') }}
        <ChevronRight class="size-4.5" />
      </Button>
    </template>
    <SettingsRow :label="t('taxSettings.year.fixed')" :value="rub(values.fixed_contributions)" @click="emit('rates')" />
    <SettingsRow
      :label="t('taxSettings.year.fixedDue')"
      :value="formatDayMonth(taxDateIso(values.fixed_due, year))"
      @click="emit('rates')"
    />
    <SettingsRow
      :label="t('taxSettings.year.extra', { rate: values.extra_rate, threshold: rub(values.extra_threshold) })"
      :value="t('taxSettings.year.extraDue', { date: extraDate })"
      @click="emit('rates')"
    />
    <SettingsRow :label="t('taxSettings.year.advances')" :value="advances" @click="emit('rates')" />
    <SettingsRow :label="t('taxSettings.year.declaration')" :value="declaration" @click="emit('rates')" />
    <p v-if="view.example" class="py-3 text-xs text-muted-foreground" data-tax-example>{{ t('taxSettings.example') }}</p>
  </SettingsCard>
</template>
