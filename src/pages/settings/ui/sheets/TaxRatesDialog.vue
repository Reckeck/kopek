<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { useUpdateTaxSettings } from '@/features/tax-settings-edit'
import { parseDecimal } from '@/shared/lib/decimal'
import { formatDayMonth } from '@/shared/lib/format'
import { firstError, integerInRange, nonNegativeAmount, required, useFormValidation } from '@/shared/lib/form'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { SwitchRow } from '@/shared/ui/switch-row'

import { taxDateIso } from '../../lib/tax-dates'
import { applyRates, rateDraft, rateFields } from '../../lib/tax-rates'
import SettingsRow from '../parts/SettingsRow.vue'

/**
 * «Ставки и сроки · год» (board «Tax rates and deadlines»): the regime's rates, the contributions and the advance day
 * as fields, the dates as rows, and the УСН switches. Saving confirms the year (ADR 07).
 */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ view: TaxSettingsView }>()
const { t } = useI18n()
const update = useUpdateTaxSettings()

const fields = computed(() => rateFields(props.view.settings.regime))
const usn = computed(() => props.view.settings.regime.startsWith('usn'))
const draft = ref<Record<string, string>>({})
const reduce = ref(true)
const extraSame = ref(false)
// The sheet can open right after the regime was saved, before the view is read again: the draft follows the regime.
watch(
  [open, () => props.view.settings.regime, () => props.view.year],
  ([now]) => {
    if (!now) return
    draft.value = rateDraft(fields.value, props.view.values, props.view.settings.reserve, props.view.settings.npd_deduction_left)
    reduce.value = props.view.values.reduce_by_contributions
    extraSame.value = props.view.values.extra_reduces_same_year
  },
  { immediate: true },
)
const rangeError = (key: string, kind: string, text: string | undefined) => {
  if (kind === 'day') return integerInRange(text, 1, 28)
  return key === 'npd_deduction_left' ? integerInRange(text, 0, 10000) : nonNegativeAmount(text)
}
const form = useFormValidation(
  computed(() =>
    Object.fromEntries(
      fields.value.map((field) => [
        field.key,
        firstError(
          required(draft.value[field.key]),
          rangeError(field.key, field.kind, draft.value[field.key]),
        ),
      ]),
    ),
  ),
  { resetOn: open },
)
const dates = computed(() => {
  const { values, year } = props.view
  return [
    { label: 'taxSettings.year.fixedDue', iso: taxDateIso(values.fixed_due, year) },
    { label: 'taxSettings.rates.declarationDue', iso: taxDateIso(values.declaration_due, year) },
    { label: 'taxSettings.rates.taxDue', iso: taxDateIso(values.tax_due, year) },
  ]
})

function save() {
  const { values, reserve, npdDeduction } = applyRates(
    fields.value,
    draft.value,
    { ...props.view.values, reduce_by_contributions: reduce.value, extra_reduces_same_year: extraSame.value },
    props.view.settings.reserve,
    (text) => parseDecimal(text) ?? text,
  )
  update.mutate(
    { year: { year: props.view.year, values, confirm: true }, reserve, ...(npdDeduction ? { npd_deduction_left: npdDeduction } : {}) },
    { onSuccess: () => (open.value = false) },
  )
}
</script>

<template>
  <Dialog
    v-model:open="open"
    :title="t('taxSettings.rates.title', { year: view.year })"
    size="sheet"
    plain
    overlay="settings-tax-rates"
  >
    <form id="settings-tax-rates-form" class="grid gap-4" novalidate data-settings-tax-rates @submit.prevent="form.submit(save, $event)">
      <FormField
        v-for="field in fields"
        :key="field.key"
        :for="`tax-rate-${field.key}`"
        :label="field.kind === 'percent' ? t('taxSettings.rates.percentField', { label: t(field.label) }) : t(field.label)"
        required
        :error="form.error(field.key)"
      >
        <Input :id="`tax-rate-${field.key}`" v-model="draft[field.key]" inputmode="decimal" autocomplete="off" />
      </FormField>
      <div v-if="usn" class="flex flex-col divide-y divide-border">
        <SettingsRow v-for="date in dates" :key="date.label" fixed :label="t(date.label)" :value="formatDayMonth(date.iso)" />
        <div class="py-3">
          <SwitchRow
            id="tax-rates-reduce"
            v-model="reduce"
            plain
            :label="t('taxSettings.rates.reduce')"
            :hint="t('taxSettings.rates.reduceHint')"
            label-class="text-base font-medium"
          />
        </div>
        <div class="py-3">
          <SwitchRow
            id="tax-rates-extra-same"
            v-model="extraSame"
            plain
            :label="t('taxSettings.rates.extraSame', { year: view.year })"
            :hint="t('taxSettings.rates.extraSameHint')"
            label-class="text-base font-medium"
          />
        </div>
      </div>
      <Button type="submit" size="lg" class="w-full" :loading="update.isPending.value">{{ t('taxSettings.rates.save') }}</Button>
    </form>
  </Dialog>
</template>
