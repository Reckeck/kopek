<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { blankRule } from '@/shared/lib/rule-graph'
import { CategorySelect } from '@/entities/category'
import { MoneyInput } from '@/entities/currency'
import { StoreNodeSelect } from '@/entities/store'
import { useCategories, useContacts } from '@/shared/api/queries'
import { categoryKeyLabel, categoryOptions } from '@/shared/lib/categories'
import { formatMoney } from '@/shared/lib/format'
import { positiveAmount, required, useFormValidation } from '@/shared/lib/form'
import { FormField } from '@/shared/ui/form-field'
import { AmountInput } from '@/shared/ui/amount-input'
import { SwitchRow } from '@/shared/ui/switch-row'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { setAsideName } from '../lib/goal-name'
import { useRuleGoal } from '../model/use-rule-goal'
import GoalRunInfo from './GoalRunInfo.vue'
import GoalShell from './GoalShell.vue'
import RegularTransferToRow from './RegularTransferToRow.vue'

/**
 * «Откладывать с каждого дохода» (Q116): on an income to [account] ([category] optional) move [N % | a sum] to [account],
 * asking «да» first or not. Saved as the rule editor's scheme (`graphOfRule`, its `asset` — Q114). «Куда» is an account
 * or a person or company (Q129, `targetContact`), picked as a regular transfer's «Куда / кому».
 */
const props = defineProps<{ automationId: string | null; account?: string | null }>()
const emit = defineEmits<{ saved: [id: string]; close: [] }>()
const { t } = useI18n()
const categories = useCategories()
const categoryLabel = (key: string) => (key ? categoryKeyLabel(key, categories.data.value, t) : '')
const contacts = useContacts()
const contactName = (id: string) => (id ? (contacts.data.value?.find((item) => item.id === id)?.name ?? '') : '')
/** «Куда» in words: the contact's name when one is picked, else the account's. */
const targetName = (draft: { target: string; targetContact: string }) =>
  draft.targetContact ? contactName(draft.targetContact) : goal.storeName(draft.target)
const goal = useRuleGoal(
  { automationId: () => props.automationId, account: () => props.account },
  (account) => ({ ...blankRule(), event: 'topup', action: 'transfer', store: account, share: '10', asks: true }),
  (rule, currency) =>
    setAsideName(
      {
        share: rule.share,
        // money: plain — the name is stored text, not a figure on screen
        sum: Number(rule.amount) ? formatMoney(rule.amount, { currency, decimals: 0 }) : '',
        category: categoryLabel(rule.category),
        target: targetName(rule),
      },
      t,
    ),
)
const rule = goal.rule
const MODES = ['share', 'sum'] as const
/** `share` keeps `''` out of the rule while a percent is typed over: an empty percent is still the percent mode. */
const percentMode = ref(rule.value.share !== '' || !rule.value.amount)
watch(
  () => rule.value.share,
  (value) => {
    if (value !== '') percentMode.value = true
  },
)
const mode = computed(() => (percentMode.value ? 'share' : 'sum'))
function pickMode(value: unknown) {
  if (value !== 'share' && value !== 'sum') return
  percentMode.value = value === 'share'
  rule.value = { ...rule.value, share: value === 'share' ? '10' : '', amount: '' }
}
const share = computed({ get: () => rule.value.share, set: (value: string | number) => (rule.value.share = String(value)) })
const incomeChoices = computed(() => categoryOptions(categories.data.value, t, ['income']))
const percentError = (value: string) => {
  const number = Number(value.replace(',', '.'))
  return Number.isFinite(number) && number > 0 && number <= 100 ? null : t('automationGoals.setAside.percentError')
}
const form = useFormValidation(() => ({
  store: required(rule.value.store),
  target: rule.value.targetContact
    ? null
    : (required(rule.value.target) ?? (rule.value.target === rule.value.store ? t('automationGoals.setAside.sameError') : null)),
  share: mode.value === 'share' ? percentError(rule.value.share) : null,
  amount: mode.value === 'sum' ? positiveAmount(rule.value.amount) : null,
}))
const summary = computed(() =>
  rule.value.store && (rule.value.target || rule.value.targetContact)
    ? t('automationGoals.setAside.summary', { from: goal.storeName(rule.value.store), to: targetName(rule.value) })
    : t('automationGoals.setAside.summaryHint'),
)
const save = (event: Event) => form.submit(() => goal.save((id) => emit('saved', id)), event)
const removeIt = () => goal.removeIt(() => emit('close'))
defineExpose({ remove: removeIt })
</script>

<template>
  <GoalShell
    v-model:name="goal.name.value"
    form-id="goal-set-aside"
    :summary="summary"
    :placeholder="goal.auto.value"
    :saving="goal.saving.value"
    :checking="goal.checking.value"
    checkable
    data-goal="setAside"
    @save="save"
    @check="goal.check"
  >
    <div class="grid grid-cols-[minmax(0,1fr)] divide-y divide-border border-y border-border" data-goal-rows>
      <FormField :error="form.error('store')">
        <StoreNodeSelect
          v-model="rule.store"
          variant="row"
          :row-label="t('automationGoals.setAside.onIncome')"
          :nodes="goal.nodes.value"
          :placeholder="t('regularPayment.pick')"
          :invalid="Boolean(form.error('store'))"
          data-goal-from
        />
      </FormField>
    </div>
    <FormField :label="t('automationGoals.setAside.category')">
      <CategorySelect v-model="rule.category" :options="incomeChoices" />
    </FormField>
    <FormField
      :for="mode === 'share' ? 'goal-set-aside-share' : 'goal-set-aside-amount'"
      :label="t('automationGoals.setAside.howMuch')"
      required
      :error="form.error('share') ?? form.error('amount')"
      data-tour="goal-set-aside-share"
    >
      <!-- One control (polish 29.11): the kind of the value beside the value itself. -->
      <div class="flex min-w-0 items-center gap-2">
        <ToggleGroup type="single" variant="segmented" :spacing="1" class="shrink-0" :model-value="mode" data-goal-share-mode @update:model-value="pickMode">
          <ToggleGroupItem v-for="entry in MODES" :key="entry" :value="entry" :data-mode="entry">
            {{ t(`automationGoals.setAside.mode.${entry}`) }}
          </ToggleGroupItem>
        </ToggleGroup>
        <AmountInput
          v-if="mode === 'share'"
          id="goal-set-aside-share"
          v-model="share"
          size="box"
          :decimals="2"
          :calculator="false"
          class="min-w-0 flex-1"
          :aria-invalid="Boolean(form.error('share')) || undefined"
          data-goal-share
        >
          <template #suffix>%</template>
        </AmountInput>
        <MoneyInput
          v-else
          id="goal-set-aside-amount"
          v-model:amount="rule.amount"
          :currency="goal.currency.value"
          fixed
          size="box"
          :calculator="false"
          class="min-w-0 flex-1"
          :aria-label="t('regularPayment.amount')"
          :invalid="Boolean(form.error('amount'))"
        />
      </div>
    </FormField>
    <div class="grid grid-cols-[minmax(0,1fr)] divide-y divide-border border-y border-border">
      <RegularTransferToRow
        v-model:store="rule.target"
        v-model:contact="rule.targetContact"
        :nodes="goal.nodes.value"
        :error="form.error('target')"
        :label="t('automationGoals.setAside.to')"
        data-goal-target
      />
      <SwitchRow
        id="goal-set-aside-asks"
        v-model="rule.asks"
        plain
        class="h-11"
        label-class="text-body font-normal text-muted-foreground"
        :label="t('rule.asks')"
        :info="t('automationGoals.setAside.asksHint')"
      />
    </div>
    <template v-if="props.automationId" #after>
      <GoalRunInfo :automation-id="props.automationId" />
    </template>
  </GoalShell>
</template>
