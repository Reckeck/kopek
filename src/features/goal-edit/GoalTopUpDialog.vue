<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { CurrencyPicker } from '@/entities/currency'
import { StoreNodeSelect } from '@/entities/store'
import { call } from '@/shared/api/ipc'
import { useStoreTree } from '@/shared/api/queries'
import { parseDecimal } from '@/shared/lib/decimal'
import { decimalMark } from '@/shared/lib/decimal-mark'
import { positiveAmount, required, useFormValidation } from '@/shared/lib/form'
import { currencySymbol, formatMoney } from '@/shared/lib/format'
import { useIsPhone } from '@/shared/lib/phone'
import { PLANNING_KEYS } from '@/shared/lib/planning'
import { isEngineWallet } from '@/shared/lib/store-engine'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { AmountKeypad } from '@/shared/ui/amount-keypad'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { KeypadAmount } from '@/shared/ui/keypad-amount'
import { Tabs } from '@/shared/ui/tabs'

import { accountsHolding, goalAfter, topUpCurrencies, type GoalMoneyWay } from './lib/goal-money-way'

/**
 * `Put aside` (boards 994333 desktop, 528269 phone): «Отложить / Вернуть» on top, the bold amount (the hero and the
 * keypad on a phone), what the goal will hold after it, the keyboard hint on a desktop. «Отложить» sets the sum (goal
 * currency) aside in the goal's wallet, capped at its free balance (`fund_goal`); «Вернуть» gives back up to what the
 * goal holds there (`withdraw_goal`). The core answers with what it moved. A goal that saves in several currencies
 * (`parts`, budget rework W5) asks which one; the account is the one that currency is kept on, or any other picked.
 */
const props = withDefaults(defineProps<{ goal: Goal; storeId?: string; saved?: string | null; parts?: PartProgress[] }>(), {
  storeId: '',
  saved: null,
  parts: () => [],
})
const open = defineModel<boolean>('open', { required: true })

const { t } = useI18n()
const phone = useIsPhone()
const queryClient = useQueryClient()
const amount = ref('')
const way = ref<GoalMoneyWay>('put')
const ways = computed(() => [
  { value: 'put', label: t('goalCard.topUp') },
  { value: 'take', label: t('goalCard.withdraw') },
])
const field = ref<InstanceType<typeof KeypadAmount>>()
const tree = useStoreTree(open)
const currencies = computed(() => topUpCurrencies(props.goal, props.parts))
const currency = ref('')
const account = ref('')
/** Only the accounts that hold the chosen currency: the sum is taken from the account's own balance of it. */
const accounts = computed(() =>
  accountsHolding(
    flattenStoreTree(tree.data.value ?? []).filter((node) => !node.store.archived && !isEngineWallet(node.store)),
    currency.value,
  ),
)
const part = computed(() => props.parts.find((entry) => entry.currency === currency.value) ?? null)
const form = useFormValidation<'amount' | 'account'>(
  () => ({ amount: positiveAmount(amount.value), account: required(account.value, 'pick') }),
  { resetOn: [open] },
)
/** The account the currency is already kept on, else the goal's own — when it holds the currency. */
const kept = () => {
  const wanted = part.value?.places[0]?.store_id ?? props.storeId
  if (!tree.data.value) return wanted
  return accounts.value.some((node) => node.store.id === wanted) ? wanted : (accounts.value[0]?.store.id ?? '')
}
// Immediate: the pots list mounts the dialog already open.
watch(
  open,
  (isOpen) => {
    if (!isOpen) return
    amount.value = ''
    way.value = 'put'
    currency.value = currencies.value[0] ?? props.goal.currency.toLowerCase()
    account.value = kept()
  },
  { immediate: true },
)
watch([currency, () => Boolean(tree.data.value)], () => {
  if (open.value && !accounts.value.some((node) => node.store.id === account.value)) account.value = kept()
})

// The hero and keypad sizes lose to the input's and button's own `text-sm` in `cn`, so they go on the inner element.
const HERO_DIGITS = '[&_input]:text-hero'
const KEYPAD_DIGITS = '[&_button]:h-12 [&_button]:text-keypad'

/** «После этого в цели будет 17 000 из 90 000 ₽» once a sum is typed. */
const after = computed(() => {
  const held = goalAfter(way.value, part.value?.saved ?? props.saved, Number(parseDecimal(amount.value) ?? 0))
  const target = part.value ? part.value.target : props.goal.target_amount
  if (held === null || target === null) return null
  const money = (value: number | string) => formatMoney(String(value), { decimals: 0, currency: currency.value })
  return t('goalCard.topUpAfter', { amount: money(held), target: money(target) })
})

function moved() {
  for (const queryKey of [...PLANNING_KEYS, ['envelopes']]) void queryClient.invalidateQueries({ queryKey })
  open.value = false
}
const input = () => ({
  input: { goal_id: props.goal.id, store_id: account.value, amount: amount.value.trim(), currency: currencies.value.length > 1 ? currency.value : null },
})
const put = useMutation({
  mutationFn: () => call<string>('fund_goal', input()),
  onSuccess: moved,
  meta: { error: 'goalCard.topUpFailed', success: 'goalCard.topUpDone' },
})
const take = useMutation({
  mutationFn: () => call<string>('withdraw_goal', input()),
  onSuccess: moved,
  meta: { error: 'goalCard.withdrawFailed', success: 'goalCard.withdrawDone' },
})
const pending = computed(() => put.isPending.value || take.isPending.value)
const submitLabel = computed(() => t(way.value === 'take' ? 'goalCard.withdraw' : 'goalCard.topUp'))
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="goal-top-up"
    form-id="goal-top-up-form"
    :title="t('goalCard.topUpTitle', { name: props.goal.name })"
    :submit-label="submitLabel"
    :pending="pending"
    @submit="form.submit(() => (way === 'take' ? take : put).mutate(), $event)"
  >
    <div class="grid gap-3">
      <Tabs v-model="way" :tabs="ways" look="segmented" fill data-goal-money-way />
      <CurrencyPicker
        v-if="currencies.length > 1"
        id="goal-top-up-currency"
        v-model="currency"
        :label="t('pots.topUpCurrency')"
        :only="currencies"
        :notice="false"
        required
        data-goal-top-up-currency
      />
      <FormField for="goal-top-up-amount" :error="form.error('amount')">
        <KeypadAmount
          id="goal-top-up-amount"
          ref="field"
          v-model="amount"
          :size="phone ? 'hero' : 'box'"
          :invalid="Boolean(form.error('amount'))"
          :aria-label="t('goalCard.topUpAmount', { currency: currency.toUpperCase() })"
          :class="phone && HERO_DIGITS"
        >
          <template #suffix>{{ currencySymbol(currency) }}</template>
        </KeypadAmount>
      </FormField>
      <FormField for="goal-top-up-account" :label="t('pots.topUpAccount')" required :error="form.error('account')">
        <StoreNodeSelect id="goal-top-up-account" v-model="account" :nodes="accounts" :invalid="Boolean(form.error('account'))" class="w-full" data-goal-top-up-account />
      </FormField>
      <!-- money: plain — two sums inside one sentence of the board («после этого в цели будет X из Y») -->
      <p v-if="after" class="text-center text-sm text-muted-foreground" data-goal-top-up-after>{{ after }}</p>
      <p v-if="!phone" class="text-xs text-muted-foreground">{{ t('goalCard.topUpKeys') }}</p>
      <AmountKeypad
        v-else
        :decimal-mark="decimalMark()"
        :class="KEYPAD_DIGITS"
        @digit="field?.press({ kind: 'digit', value: $event })"
        @decimal="field?.press({ kind: 'decimal' })"
        @backspace="field?.press({ kind: 'backspace' })"
        @operator="field?.press({ kind: 'operator', value: $event })"
      />
    </div>
  </FormDialog>
</template>
