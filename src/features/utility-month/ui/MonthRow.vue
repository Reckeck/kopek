<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { MoneyPhrase } from '@/entities/currency'
import { AmountInput } from '@/shared/ui/amount-input'
import { Checkbox } from '@/shared/ui/checkbox'

import { monthNote } from '../lib/month-note'
import type { MonthRowModel } from '../utility-month.types'
import MonthPaidLine from './MonthPaidLine.vue'
import MonthReadings from './MonthReadings.vue'

/**
 * One item of the home in the month sheet (mockup U3): its name, the amount actually paid (prefilled from the
 * calculation, typed over by hand) and the tick «платим сейчас»; a metered item adds «было → сейчас» and the live
 * calculation line; an item paid already is one «✓ оплачено …» line instead.
 */
const props = defineProps<{
  row: MonthRowModel
  values: Record<string, string>
  period: string
  automation: string | null
  account: string
  errors: Record<string, string | null | undefined>
  focusReading?: boolean
}>()
const emit = defineEmits<{ reading: [key: string, value: string]; amount: [value: string]; tick: [value: boolean] }>()
const { t } = useI18n()

const item = computed(() => props.row.line.item)
const id = computed(() => `month-row-${item.value.id}`)
const open = computed(() => props.row.state === 'open')
const note = computed(() =>
  monthNote(
    { line: props.row.line, period: props.period, used: props.row.used, calculated: props.row.calculated, automation: props.automation },
    t,
  ),
)
</script>

<template>
  <li class="grid gap-1.5 border-b border-border py-3" :data-month-row="item.id" :data-state="props.row.state">
    <div class="flex min-h-11 items-center gap-3">
      <label :for="id" class="min-w-0 flex-1 truncate text-base font-medium" :class="!open && 'text-muted-foreground'">{{ item.name }}</label>
      <AmountInput
        v-if="open"
        :id="id"
        :model-value="props.row.amount"
        :calculator="false"
        :aria-label="t('utilityBill.amountOf', { name: item.name })"
        class="h-11 w-28 shrink-0 [&_input]:text-right [&_input]:font-semibold"
        data-month-amount
        @update:model-value="emit('amount', String($event))"
      />
      <Checkbox
        v-if="props.row.state !== 'paid'"
        class="size-5.5 shrink-0"
        :model-value="props.row.ticked"
        :disabled="!open"
        :aria-label="t('utilityBill.include', { name: item.name })"
        data-month-tick
        @update:model-value="emit('tick', $event === true)"
      />
    </div>
    <MonthPaidLine
      v-if="props.row.state === 'paid'"
      :tx="props.row.paidTx"
      :account="props.account"
      :amount="props.row.line.paid"
      :currency="item.currency"
    />
    <template v-else>
      <MonthReadings
        v-if="props.row.fields.length"
        :fields="props.row.fields"
        :values="props.values"
        :errors="props.errors"
        :focus="props.focusReading"
        @input="(key, value) => emit('reading', key, value)"
      />
      <p class="min-h-5 text-sm text-muted-foreground tabular-nums" data-month-calc><MoneyPhrase :parts="note" /></p>
    </template>
  </li>
</template>
