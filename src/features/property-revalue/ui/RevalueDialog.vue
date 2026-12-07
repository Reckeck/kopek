<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NotebookPen, TrendingUp } from 'lucide-vue-next'

import { MoneyInput } from '@/entities/currency'
import { decimalMul } from '@/shared/lib/decimal'
import { decimalMark } from '@/shared/lib/decimal-mark'
import { required, useFormValidation } from '@/shared/lib/form'
import { formatDate, formatMoney } from '@/shared/lib/format'
import { useIsPhone } from '@/shared/lib/phone'
import { localDate } from '@/shared/lib/planning'
import { AmountKeypad } from '@/shared/ui/amount-keypad'
import { Button } from '@/shared/ui/button'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { Dialog } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Toggle } from '@/shared/ui/toggle'

import { capitalMove, followsInflation, INFLATION_RULE, unitPriceOf, valuedOf, worthNow } from '../lib/revalue'
import { usePropertyValues, useRevalue } from '../model/use-revalue'

/**
 * «Новая оценка» (boards «Revalue» 387557 phone, 1023104 desktop): the whole value (the hero with the keypad on a
 * phone, the bold box on a desktop), what it does to the capital («в бюджет это не попадёт»), the day, «Заметка» and «Расти с
 * инфляцией» (the revalue rule without a percent of its own). A valuation, not an operation. With `valuation` the
 * sheet opens that saved valuation — its value, day and note; saved on the same day it replaces it.
 */
const props = defineProps<{ storeId: string; valuation?: Valuation | null }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const phone = useIsPhone()
const values = usePropertyValues(() => props.storeId)
const valued = computed(() => valuedOf(values.data.value))
const now = computed(() => worthNow(valued.value))
const currency = ref('')
const amount = ref('')
const date = ref('')
const grow = ref(false)
const note = ref('')
const noteOpen = ref(false)
const box = ref<InstanceType<typeof MoneyInput>>()
watch(
  [open, valued],
  ([isOpen]) => {
    if (!isOpen) return
    const saved = props.valuation ?? null
    amount.value = (saved && valued.value && decimalMul(saved.unit_price, valued.value.quantity)) || ''
    date.value = saved?.date ?? localDate(new Date())
    currency.value = (valued.value?.currency ?? '').toUpperCase()
    grow.value = followsInflation(valued.value?.rule)
    note.value = saved?.note ?? ''
    noteOpen.value = Boolean(note.value)
  },
  { immediate: true },
)
// money: plain — today's worth and the move are parts of one sentence
const money = (value: string) => formatMoney(value, { currency: currency.value, decimals: 0 })
const move = computed(() => capitalMove(now.value, amount.value))
const hint = computed(() => {
  if (!now.value) return t('revalue.first')
  const head = t('revalue.now', { amount: money(now.value) })
  if (!move.value || move.value.way === 'same') return `${head}. ${t('revalue.notBudget')}`
  return `${head} · ${t(`revalue.${move.value.way}`, { amount: money(move.value.amount) })}. ${t('revalue.notBudget')}`
})
const form = useFormValidation(
  () => ({ amount: valued.value ? required(amount.value) : t('revalue.nothing') }),
  { resetOn: open },
)
const save = useRevalue()
const title = computed(() =>
  props.valuation ? t('revalue.historyRow', { date: formatDate(`${props.valuation.date}T12:00`) }) : t('revalue.title'),
)
const HERO_DIGITS = '[&_input]:text-hero'
const KEYPAD_DIGITS = '[&_button]:h-12 [&_button]:text-keypad'
const CHIP = 'w-auto gap-1.5 rounded-full bg-card px-3 text-sm [&_svg]:text-muted-foreground'

function submit(event: Event) {
  form.submit(() => {
    const thing = valued.value
    const unit = thing ? unitPriceOf(amount.value, thing.quantity) : null
    if (!thing || !unit) return
    const before = followsInflation(thing.rule)
    save.mutate(
      {
        input: {
          store_id: props.storeId,
          asset_key: thing.asset_key,
          date: date.value,
          unit_price: unit,
          currency: currency.value.toLowerCase(),
          note: note.value.trim() || undefined,
        },
        rule: grow.value === before ? undefined : grow.value ? INFLATION_RULE : null,
        previousRule: thing.rule,
      },
      { onSuccess: () => (open.value = false) },
    )
  }, event)
}
</script>

<template>
  <Dialog v-model:open="open" overlay="revalue" size="sheet" :title="title">
    <form id="revalue" class="flex flex-col gap-3" data-revalue @submit.prevent="submit">
      <p v-if="!valued && !values.isPending.value" class="text-sm text-muted-foreground" data-revalue-nothing>{{ t('revalue.nothing') }}</p>
      <FormField for="revalue-amount" :error="form.error('amount')">
        <MoneyInput
          id="revalue-amount"
          ref="box"
          v-model:amount="amount"
          v-model:currency="currency"
          keypad
          fixed
          :size="phone ? 'hero' : 'box'"
          :invalid="Boolean(form.error('amount'))"
          :aria-label="t('revalue.amount')"
          :class="phone && HERO_DIGITS"
          data-revalue-amount
        />
      </FormField>
      <p class="text-center text-sm text-muted-foreground" data-revalue-hint>{{ hint }}</p>
      <div class="flex flex-wrap gap-2">
        <DateTimePicker id="revalue-date" v-model="date" required :class="CHIP" :aria-label="t('revalue.date')" data-revalue-date />
        <Button type="button" variant="chip" :class="CHIP" :aria-expanded="noteOpen" data-revalue-note-chip @click="noteOpen = !noteOpen">
          <NotebookPen class="size-4" />{{ t('revalue.note') }}
        </Button>
        <Toggle v-model="grow" variant="chip" :class="CHIP" data-revalue-inflation>
          <TrendingUp class="size-4" />{{ t('revalue.inflation') }}
        </Toggle>
      </div>
      <FormField v-if="noteOpen" for="revalue-note" :label="t('revalue.note')">
        <Input id="revalue-note" v-model="note" :placeholder="t('revalue.notePlaceholder')" data-revalue-note />
      </FormField>
      <p v-if="!phone" class="text-xs text-muted-foreground">{{ t('reconcile.keys') }}</p>
      <AmountKeypad
        :decimal-mark="decimalMark()"
        :class="KEYPAD_DIGITS"
        @digit="box?.press({ kind: 'digit', value: $event })"
        @decimal="box?.press({ kind: 'decimal' })"
        @backspace="box?.press({ kind: 'backspace' })"
        @operator="box?.press({ kind: 'operator', value: $event })"
      />
      <Button size="lg" type="submit" class="w-full" :loading="save.isPending.value" data-revalue-save>
        {{ t('revalue.save') }}
      </Button>
    </form>
  </Dialog>
</template>
