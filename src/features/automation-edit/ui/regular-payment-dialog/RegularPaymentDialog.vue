<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { StoreNodeSelect } from '@/entities/store'
import { useCategories } from '@/shared/api/queries'
import { categoryKeyLabel } from '@/shared/lib/categories'
import { currencySymbol, formatDayMonth } from '@/shared/lib/format'
import { useSettingsStore } from '@/shared/store/settings'
import { AmountInput } from '@/shared/ui/amount-input'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { OptionPicker } from '@/shared/ui/option-picker'

import { templateAssetOf, templateToInput } from '../../lib/template-input'
import { useRegularPayment } from '../../model/use-regular-payment'
import { useRegularPaymentSave } from '../../model/use-regular-payment-save'
import RegularModeField from './RegularModeField.vue'

/**
 * «Регулярный платёж» (phone 482064, desktop 1029000): the sum in a box, then rows — «Что», «Со счёта», «Когда»,
 * «За какой период» (an income: the backend keeps the month only for one), «Если выходной» — how it is booked, whether
 * the sum differs, the next dates and «Сохранить». `automation` edits a stored repeat; without it a new expense is made.
 * «От кого» of an income, «Кому» of a payment (Q76): the host fills `#contact` with its contact field as a row.
 */
const props = withDefaults(defineProps<{ automation?: Automation | null }>(), { automation: null })
const open = defineModel<boolean>('open', { required: true })
defineSlots<{ contact?(props: { id: string; label: string; value: string; set: (id: string) => void }): unknown }>()
const { t } = useI18n()
const settings = useSettingsStore()
const categories = useCategories()

const view = useRegularPayment(open, () => props.automation)
const fields = view.fields
const asset = computed(() => templateAssetOf((props.automation?.template as unknown as Transaction) ?? null))
const currency = computed(() => asset.value?.symbol ?? settings.baseCurrency)
const save = useRegularPaymentSave(() => (open.value = false))

const nextDates = computed(() => (view.dates.data.value ?? []).slice(0, 3).map((date) => formatDayMonth(date)).join(', '))
const name = () =>
  props.automation?.name ||
  (fields.value.draft.category && categoryKeyLabel(fields.value.draft.category, categories.data.value, t)) ||
  t('regularPayment.title')

function submit(event: Event) {
  view.form.submit(() => {
    const schedule = view.schedule.value
    if (!schedule) return
    const template = templateToInput(fields.value.draft, fields.value.storeId, asset.value, settings.baseCurrency, props.automation?.property_id ?? '')
    const firstAt = view.dates.data.value?.[0] ?? new Date().toISOString()
    save.mutate({ automation: props.automation, fields: fields.value, schedule, template, name: name(), firstAt })
  }, event)
}
const ROW = 'border-b border-border'
</script>

<template>
  <Dialog overlay="regular-payment" v-model:open="open" plain size="sheet" :title="t('regularPayment.title')">
    <form id="regular-payment-form" class="grid" data-regular-payment @submit.prevent="submit">
      <FormField for="regular-amount" :error="view.form.error('amount')" class="pb-1">
        <AmountInput
          id="regular-amount"
          v-model="fields.draft.amount"
          size="box"
          :calculator="false"
          :aria-label="t('regularPayment.amount')"
          :aria-invalid="Boolean(view.form.error('amount'))"
        >
          <template #suffix>{{ currencySymbol(currency) }}</template>
        </AmountInput>
      </FormField>
      <FormField v-if="view.kind.value !== 'transfer'" :error="view.form.error('category')">
        <OptionPicker
          v-model="fields.draft.category"
          variant="row"
          :class="ROW"
          :label="t('regularPayment.what')"
          :title="t('regularPayment.what')"
          :placeholder="t('regularPayment.pick')"
          :options="view.categoryChoices.value"
          :invalid="Boolean(view.form.error('category'))"
          searchable
        />
      </FormField>
      <FormField :error="view.form.error('store')">
        <StoreNodeSelect
          v-model="fields.storeId"
          variant="row"
          :class="ROW"
          :row-label="t(view.kind.value === 'topup' ? 'regularPayment.toStore' : 'regularPayment.fromStore')"
          :nodes="view.nodes.value"
          :placeholder="t('regularPayment.pick')"
        />
      </FormField>
      <div v-if="$slots.contact && view.kind.value !== 'transfer'" :class="ROW" data-tour="regular-contact">
        <slot
          name="contact"
          id="regular-contact"
          :label="t(view.kind.value === 'topup' ? 'salaryEmployer.from' : 'salaryEmployer.to')"
          :value="fields.draft.contactId"
          :set="(id: string) => (fields.draft.contactId = id)"
        />
      </div>
      <FormField v-if="view.kind.value === 'transfer'" :error="view.form.error('to')">
        <StoreNodeSelect
          v-model="fields.draft.to"
          variant="row"
          :class="ROW"
          :row-label="t('regularPayment.where')"
          :nodes="view.nodes.value"
          :placeholder="t('regularPayment.pick')"
        />
      </FormField>
      <OptionPicker
        v-model="fields.when"
        variant="row"
        :class="ROW"
        :label="t('regularPayment.whenLabel')"
        :title="t('regularPayment.whenLabel')"
        :options="view.whenOptions.value"
      />
      <OptionPicker
        v-if="view.kind.value === 'topup'"
        v-model="fields.period"
        variant="row"
        :class="ROW"
        :label="t('regularPayment.periodLabel')"
        :title="t('regularPayment.periodLabel')"
        :placeholder="t('regularPayment.period.none')"
        :options="view.periodOptions.value"
      />
      <OptionPicker
        v-model="fields.workdayShift"
        variant="row"
        :class="ROW"
        :label="t('regularPayment.shiftLabel')"
        :title="t('regularPayment.shiftLabel')"
        :options="view.shiftOptions.value"
      />
      <RegularModeField v-model:mode="fields.mode" v-model:varies="fields.varies" />
      <p class="min-h-5 pt-1.5 text-xs text-muted-foreground" data-regular-dates>
        <template v-if="nextDates">{{ t('regularPayment.next', { dates: nextDates }) }}</template>
      </p>
      <Button type="submit" class="mt-1 h-11 w-full text-base" :loading="save.isPending.value" data-regular-save>{{ t('actions.save') }}</Button>
    </form>
  </Dialog>
</template>
