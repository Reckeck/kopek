<script setup lang="ts">
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { byUsage, useFrequentCategory } from '@/entities/category'
import { useCategories } from '@/shared/api/queries'
import { type CategoryOption, categoryOptions } from '@/shared/lib/categories'
import { currencySymbol } from '@/shared/lib/format'
import type { FieldError } from '@/shared/lib/form'
import { useIsPhone } from '@/shared/lib/phone'
import { AmountInput } from '@/shared/ui/amount-input'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { FormField } from '@/shared/ui/form-field'

import { quickAssetStoreId, type QuickField, type QuickFormState } from '../../lib/quick-form'
import { useQuickAsset } from '../../model/use-quick-asset'
import { AccountRefPicker } from '../account-ref-picker'
import KindRow from './KindRow.vue'
import TextRow from './TextRow.vue'

/**
 * «Изменить операцию» (boards 466664, 467189): the same operation, every field a line — the amount on
 * top (the hero a tap opens the keyboard of, the box on a desktop), then «Вид», the wallet or the two
 * sides of a transfer, the category, whom, the date and time, the note; the rare fields come in `#more`
 * as the last line. Errors stay under the line (rule 13). An exchange or a contact side keeps the
 * quick form: they have no lines of their own yet.
 */
defineSlots<{
  category(props: { options: CategoryOption[]; invalid: boolean }): unknown
  more(): unknown
}>()
const props = defineProps<{ errors: Partial<Record<QuickField, FieldError | undefined>> }>()
const form = defineModel<QuickFormState>('form', { required: true })
const payee = defineModel<string>('payee', { default: '' })
const { t } = useI18n()
const phone = useIsPhone()

type EditKind = 'payment' | 'topup' | 'transfer'
const kind = computed<EditKind>({
  get: () => (form.value.kind === 'convert' ? 'transfer' : form.value.kind),
  set: (value) => {
    form.value.kind = value
  },
})
const transfer = computed(() => kind.value === 'transfer')
const categories = useCategories()
const GROUPS = { payment: ['daily', 'fixed', 'savings'], topup: ['income', 'savings'] } as const
const usage = useFrequentCategory(() => (form.value.kind === 'topup' ? 'topup' : 'payment')).usage
const options = computed(() =>
  kind.value === 'transfer' ? [] : byUsage(categoryOptions(categories.data.value, t, GROUPS[kind.value]), usage.value),
)
// A category of the other kind does not carry over.
watch(options, (list) => {
  const kept = form.value.categories.filter((key) => list.some((option) => option.value === key))
  if (kept.length !== form.value.categories.length) form.value.categories = kept
})
const amountAsset = useQuickAsset(() => quickAssetStoreId(form.value))
const currency = computed(() => (amountAsset.value ? currencySymbol(amountAsset.value.symbol) : ''))
const moment = computed({
  get: () => form.value.timestamp,
  set: (value: string | null) => {
    form.value.timestamp = value ?? ''
  },
})
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)] gap-2" data-quick-edit>
    <FormField :error="props.errors.amount ?? undefined">
      <AmountInput
        id="quick-amount"
        v-model="form.amount"
        :size="phone ? 'hero' : 'box'"
        :calculator="false"
        :aria-label="t('form.sum')"
        :aria-invalid="Boolean(props.errors.amount) || undefined"
        :class="props.errors.amount && 'border-destructive'"
        data-quick-amount
      >
        <template v-if="currency" #suffix><span>{{ currency }}</span></template>
      </AmountInput>
    </FormField>
    <div class="grid grid-cols-[minmax(0,1fr)] divide-y divide-border">
      <KindRow v-model="kind" />
      <FormField :error="(transfer ? null : props.errors.storeId) ?? undefined" class="gap-0">
        <AccountRefPicker
          id="quick-store"
          v-model="form.storeId"
          variant="row"
          :row-label="transfer ? t('quickAdd.from') : t('quickAdd.accountRow')"
          :placeholder="t(kind === 'topup' ? 'quickAdd.toWhich' : 'quickAdd.fromWhich')"
          :invalid="Boolean(props.errors.storeId)"
        />
      </FormField>
      <FormField v-if="transfer" :error="props.errors.toStoreId ?? undefined" class="gap-0">
        <AccountRefPicker
          id="quick-to-store"
          v-model="form.toStoreId"
          variant="row"
          :row-label="t('quickAdd.to')"
          :placeholder="t('quickAdd.toWhich')"
          :invalid="Boolean(props.errors.toStoreId)"
        />
      </FormField>
      <FormField v-else :error="props.errors.category ?? undefined" class="gap-0">
        <slot name="category" :options="options" :invalid="Boolean(props.errors.category)" />
      </FormField>
      <TextRow v-if="!transfer" id="quick-payee" v-model="payee" :label="t(kind === 'topup' ? 'quickAdd.fromWhomRow' : 'quickAdd.toWhomRow')" :maxlength="120" />
      <FormField :error="props.errors.timestamp ?? undefined" class="gap-0">
        <DateTimePicker id="quick-date" v-model="moment" mode="datetime" required :row-label="t('quickAdd.dateRow')" :invalid="Boolean(props.errors.timestamp)" />
      </FormField>
      <TextRow id="quick-note" v-model="form.note" :label="t('quickAdd.note')" :placeholder="t('quickAdd.notePlaceholder')" />
      <slot name="more" />
    </div>
  </div>
</template>
