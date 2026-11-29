<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { blankRule } from '@/shared/lib/rule-graph'
import { formatMoney } from '@/shared/lib/format'
import { positiveAmount, required, useFormValidation } from '@/shared/lib/form'
import { OptionPicker, type PickerOption } from '@/shared/ui/option-picker'

import { priceName, watchName } from '../lib/goal-name'
import type { AutomationKind } from '../lib/goals'
import { usePriceWatch } from '../model/use-price-watch'
import { useRuleGoal } from '../model/use-rule-goal'
import GoalRunInfo from './GoalRunInfo.vue'
import GoalShell from './GoalShell.vue'
import WatchBalanceFields from './WatchBalanceFields.vue'
import WatchPriceFields from './WatchPriceFields.vue'

/**
 * «Следить за счётом или ценой» (Q116): an account's balance below or above a line (the rule editor's scheme, a notice)
 * or an asset's price (a price alert). A new one picks which; an existing one opens as what it is.
 */
const props = defineProps<{ automationId: string | null; kind: AutomationKind | null; account?: string | null }>()
const emit = defineEmits<{ saved: [id: string]; close: [] }>()
const { t } = useI18n()
const mode = ref<'balance' | 'price'>(props.kind === 'alert' ? 'price' : 'balance')
const modes = computed<PickerOption[]>(() => ['balance', 'price'].map((value) => ({ value, label: t(`automationGoals.watch.mode.${value}`) })))
const modeModel = computed({ get: () => mode.value, set: (value: string) => (mode.value = value === 'price' ? 'price' : 'balance') })
const conditions = computed<PickerOption[]>(() =>
  ['below', 'above'].map((value) => ({ value, label: t(`automationGoals.watch.condition.${value}`) })),
)
const done = (id: string) => emit('saved', id)
const scope = (kind: AutomationKind) => ({ automationId: () => (props.kind === kind ? props.automationId : null), account: () => props.account })

// money: plain — the name is stored text, not a figure on screen
const lineText = (amount: string, currency: string) => (Number(amount) ? formatMoney(amount, { currency, decimals: 0 }) : '')
const balance = useRuleGoal(
  scope('scheme'),
  (account) => ({ ...blankRule(), event: 'balance', action: 'notify', store: account, threshold: '', asks: false }),
  (rule, currency) =>
    rule.store && Number(rule.threshold)
      ? watchName({ store: balance.storeName(rule.store), sum: lineText(rule.threshold, currency), above: rule.above }, t)
      : '',
)
const price = usePriceWatch(scope('alert'), done)
const balanceForm = useFormValidation(() => ({ store: required(balance.rule.value.store), threshold: positiveAmount(balance.rule.value.threshold) }))

const priceTitle = computed(() => {
  const fields = price.fields.value
  const level = fields.price ? `${fields.price} ${fields.currency.toUpperCase()}` : ''
  return priceName({ asset: fields.asset?.symbol ?? '', price: level, above: fields.condition === 'above' })
})
const balanceSet = computed(() => Boolean(balance.rule.value.store && Number(balance.rule.value.threshold)))
const summary = computed(() => {
  if (mode.value === 'price') return price.fields.value.asset && price.fields.value.price ? priceTitle.value : t('automationGoals.watch.priceHint')
  return balanceSet.value ? t('automationGoals.watch.summary') : t('automationGoals.watch.balanceHint')
})
const saving = computed(() => (mode.value === 'price' ? price.save.isPending.value : balance.saving.value))
const name = computed({
  get: () => (mode.value === 'price' ? priceTitle.value : balance.name.value),
  set: (value: string) => {
    if (mode.value === 'balance') balance.name.value = value
  },
})
function save(event: Event) {
  if (mode.value === 'price') return price.submit(event)
  balanceForm.submit(() => {
    balance.rule.value.text = balance.name.value
    balance.save(done)
  }, event)
}
const remove = () => (mode.value === 'price' ? price.removeIt : balance.removeIt)(() => emit('close'))
defineExpose({ remove })
</script>

<template>
  <GoalShell
    v-model:name="name"
    form-id="goal-watch"
    :summary="summary"
    :placeholder="balance.auto.value"
    :saving="saving"
    :checking="balance.checking.value"
    :checkable="mode === 'balance'"
    :nameless="mode === 'price'"
    data-goal="watch"
    :data-watch="mode"
    @save="save"
    @check="balance.check"
  >
    <WatchBalanceFields
      v-if="mode === 'balance'"
      :goal="balance"
      :conditions="conditions"
      :errors="{ store: balanceForm.error('store') ?? null, threshold: balanceForm.error('threshold') ?? null }"
    >
      <template v-if="!props.automationId" #lead>
        <OptionPicker
          v-model="modeModel"
          variant="row"
          :label="t('automationGoals.watch.what')"
          :title="t('automationGoals.watch.what')"
          :options="modes"
          data-goal-watch-mode
          data-tour="goal-watch-mode"
        />
      </template>
    </WatchBalanceFields>
    <WatchPriceFields
      v-else
      v-model="price.fields.value"
      :conditions="conditions"
      :errors="{ asset: price.form.error('asset') ?? null, price: price.form.error('price') ?? null }"
    >
      <template v-if="!props.automationId" #lead>
        <OptionPicker
          v-model="modeModel"
          variant="row"
          :label="t('automationGoals.watch.what')"
          :title="t('automationGoals.watch.what')"
          :options="modes"
          data-goal-watch-mode
          data-tour="goal-watch-mode"
        />
      </template>
    </WatchPriceFields>
    <template v-if="props.automationId && props.kind === 'scheme'" #after>
      <GoalRunInfo :automation-id="props.automationId" />
    </template>
  </GoalShell>
</template>
