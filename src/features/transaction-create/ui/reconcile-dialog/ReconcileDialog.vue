<script setup lang="ts">
import { computed, ref, toRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Info } from 'lucide-vue-next'

import { txMeta } from '@/shared/lib/transactions'
import { useStoreTree } from '@/shared/api/queries'
import { decimalMark } from '@/shared/lib/decimal-mark'
import { required, useFormValidation } from '@/shared/lib/form'
import { formatDateTime, formatMoney } from '@/shared/lib/format'
import { useIsPhone } from '@/shared/lib/phone'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { AmountKeypad } from '@/shared/ui/amount-keypad'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'

import { MoneyInput } from '@/entities/currency'

import { reconcileCurrencies, reconcileCurrency, reconcileDiff, reconcileInput, reconcileLine, type ReconcileWay } from '../../lib/reconcile'
import { adjustmentAfter, reconcileEditPlan } from '../../lib/reconcile-edit'
import { emptySplitRow, type SplitRow, splitErrors, splitInputs, splitRules } from '../../lib/reconcile-split'
import { useReconcileEdit } from '../../model/use-reconcile-edit'
import { useReconcileDraft, useReconcileSave, useReconcileSplitSave } from '../../model/use-reconcile'
import ReconcileSplit from './ReconcileSplit.vue'
import ReconcileWays from './ReconcileWays.vue'

/**
 * «Сверить баланс» (boards 1025156 desktop, 389343 phone): how much the ledger holds, the amount
 * that is really there (the bold box on a desktop, the hero with the keypad on a phone), the
 * difference, and how to write it — a spend or an income with no category, a correction, or a shortfall laid out
 * as spends by category («Разложить по тратам»).
 * A reconcile with no difference writes nothing and closes. On an account with sub-accounts the books are its own
 * balance (a bank statement is per account), and the line says so: «без субсчетов».
 */
const props = defineProps<{ storeId: string; currency: string; edit?: Transaction | null }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const phone = useIsPhone()

const editing = toRef(() => props.edit ?? null)
const draft = useReconcileDraft(toRef(() => props.storeId), open, editing)
const tree = useStoreTree()
const hasSubAccounts = computed(() =>
  flattenStoreTree(tree.data.value ?? []).some((node) => node.store.id === props.storeId && node.children.some((child) => !child.store.archived)),
)
/** Which of the account's currencies is checked (Q98): cash with ₽ and ฿ picks one in the amount's own button. */
const picked = ref(props.currency)
const held = computed(() => reconcileCurrencies(draft.data.value?.lines ?? [], props.currency))
const chosen = computed({
  get: () => reconcileCurrency(held.value, picked.value),
  set: (code: string) => {
    picked.value = code
  },
})
const line = computed(() => reconcileLine(draft.data.value?.lines ?? [], chosen.value))
const actual = ref('')
const way = ref<ReconcileWay>('record')
const rows = ref<SplitRow[]>([emptySplitRow()])
const amount = ref<InstanceType<typeof MoneyInput>>()
watch(open, (now) => {
  if (!now) return
  picked.value = props.currency
  actual.value = editing.value ? adjustmentAfter(editing.value, props.currency) : ''
  way.value = editing.value ? 'adjust' : 'record'
  rows.value = [emptySplitRow()]
}, { immediate: true })

const diff = computed(() => reconcileDiff(line.value.before, actual.value))
/** What a split lays out: the shortfall, only when less money is there than the books say. */
const shortfall = computed(() => (diff.value?.startsWith('-') ? diff.value.slice(1) : null))
const splitting = computed(() => way.value === 'split' && shortfall.value !== null)
watch(shortfall, (now) => {
  if (now === null && way.value === 'split') way.value = 'record'
})
const code = computed(() => line.value.asset.symbol.toLowerCase())
// money: plain — the ledger balance and the difference are parts of a sentence
const money = (value: string) => formatMoney(value, { currency: code.value })
const ledgerText = computed(() => t(hasSubAccounts.value ? 'reconcile.ledgerOwn' : 'reconcile.ledger', { amount: money(line.value.before) }))
const form = useFormValidation<string>(
  () => ({
    actual: required(actual.value),
    ...(splitting.value && shortfall.value ? splitRules(splitErrors(shortfall.value, rows.value)) : {}),
  }),
  { resetOn: open },
)
// The hero and keypad sizes lose to the input's and button's own `text-sm` in `cn` (tailwind-merge
// does not know `text-hero`/`text-keypad` are font sizes), so they are set on the inner element here.
const HERO_DIGITS = '[&_input]:text-hero'
const KEYPAD_DIGITS = '[&_button]:h-12 [&_button]:text-keypad'
const save = useReconcileSave(() => (open.value = false))
const saveEdit = useReconcileEdit(() => (open.value = false))
const saveSplit = useReconcileSplitSave(() => (open.value = false))
const saving = computed(() => save.isPending.value || saveEdit.isPending.value || saveSplit.isPending.value)

function submit(event: Event) {
  form.submit(() => {
    if (editing.value) return saveEdit.mutate(reconcileEditPlan(editing.value, line.value, actual.value))
    if (splitting.value) return saveSplit.mutate(splitInputs(props.storeId, line.value, rows.value))
    const input = reconcileInput(way.value, props.storeId, line.value, actual.value)
    if (input) save.mutate(input)
    else open.value = false
  }, event)
}
</script>

<template>
  <Dialog v-model:open="open" overlay="reconcile" size="sheet" :title="t(editing ? 'reconcile.editTitle' : 'reconcile.title')">
    <form id="reconcile" class="flex flex-col gap-2" @submit.prevent="submit">
      <p class="text-center text-sm text-muted-foreground" data-reconcile-ledger>{{ ledgerText }}</p>
      <p v-if="editing" class="text-center text-xs text-muted-foreground" data-reconcile-date>
        {{ t('reconcile.editDate', { date: formatDateTime(txMeta(editing).timestamp) }) }}
      </p>
      <FormField for="reconcile-amount" :error="form.error('actual')">
        <MoneyInput
          id="reconcile-amount"
          ref="amount"
          v-model:amount="actual"
          v-model:currency="chosen"
          keypad
          :size="phone ? 'hero' : 'box'"
          :currencies="held"
          :fixed="Boolean(editing)"
          :invalid="Boolean(form.error('actual'))"
          :aria-label="t('reconcile.amount')"
          :class="phone && HERO_DIGITS"
        />
      </FormField>
      <Alert v-if="diff && diff !== '0'" variant="warning">
        <Info />
        <AlertDescription class="text-foreground!">{{ t('reconcile.diff', { amount: money(diff) }) }}</AlertDescription>
      </Alert>
      <ReconcileWays
        v-if="!editing"
        v-model="way"
        :income="Boolean(diff && !diff.startsWith('-') && diff !== '0')"
        :splittable="shortfall !== null"
      />
      <ReconcileSplit v-if="splitting && shortfall" v-model="rows" :total="shortfall" :currency="chosen" :form="form" />
      <p v-if="!phone" class="text-xs text-muted-foreground">{{ t('reconcile.keys') }}</p>
      <AmountKeypad
        :decimal-mark="decimalMark()"
        :class="KEYPAD_DIGITS"
        @digit="amount?.press({ kind: 'digit', value: $event })"
        @decimal="amount?.press({ kind: 'decimal' })"
        @backspace="amount?.press({ kind: 'backspace' })"
        @operator="amount?.press({ kind: 'operator', value: $event })"
      />
      <Button size="lg" type="submit" class="w-full" :loading="saving">
        {{ t(editing ? 'reconcile.editSubmit' : 'reconcile.submit') }}
      </Button>
    </form>
  </Dialog>
</template>
