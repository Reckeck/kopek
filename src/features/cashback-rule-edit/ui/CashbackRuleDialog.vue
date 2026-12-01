<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { AssetInput } from '@/entities/asset'
import { CategorySelect } from '@/entities/category'
import { StoreNodeSelect } from '@/entities/store'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { useCategories, useStoreTree } from '@/shared/api/queries'
import { categoryOptions } from '@/shared/lib/categories'
import { useFormValidation } from '@/shared/lib/form'
import { AmountInput } from '@/shared/ui/amount-input'
import { Button } from '@/shared/ui/button'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'

import { type RuleField, ruleErrors, ruleFormOf, ruleOf } from '../lib/cashback-rule'
import { type CashbackRuleSave, useSetCashbackRule } from '../model/use-cashback-rule'

/**
 * The cashback rule of a card or account (receipt-tax-cashback D6): the percent, the caps, the minimum purchase, the
 * categories that earn nothing, where and in what it is paid, and how many days the accrual is awaited. The percent
 * is required, everything else may stay blank (rule 13); the pickers are the project's own (rule 14).
 */
const props = defineProps<{ store: Store }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const save = useSetCashbackRule()

const form = ref(ruleFormOf(props.store.cashback))
watch(open, (now) => {
  if (now) form.value = ruleFormOf(props.store.cashback)
})
const checks = useFormValidation<RuleField>(() => ruleErrors(form.value), { resetOn: open })

const categories = useCategories()
const categoryChoices = computed(() => categoryOptions(categories.data.value, t, ['daily', 'fixed', 'savings']))
const tree = useStoreTree()
const nodes = computed(() => flattenStoreTree(tree.data.value ?? []).filter((node) => !node.store.archived))

function submit() {
  const payload: CashbackRuleSave = {
    storeId: props.store.id,
    rule: ruleOf(form.value),
    before: props.store.cashback ?? null,
  }
  save.mutate(payload, { onSuccess: () => (open.value = false) })
}
function remove() {
  save.mutate(
    { storeId: props.store.id, rule: null, before: props.store.cashback ?? null },
    { onSuccess: () => (open.value = false) },
  )
}
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="cashback-rule"
    form-id="cashback-rule"
    size="sm"
    :title="t('cashbackRule.title')"
    :pending="save.isPending.value"
    @submit="checks.submit(submit, $event)"
  >
    <div class="grid gap-4" data-cashback-rule-form>
      <FormField for="cashback-percent" :label="t('cashbackRule.percent')" required :error="checks.error('percent')">
        <AmountInput id="cashback-percent" v-model="form.percent" :decimals="2" :calculator="false" :aria-invalid="Boolean(checks.error('percent')) || undefined">
          <template #suffix>%</template>
        </AmountInput>
      </FormField>
      <div class="grid gap-4 @sm:grid-cols-2">
        <FormField for="cashback-op-cap" :label="t('cashbackRule.perOperationCap')" :error="checks.error('perOperationCap')">
          <AmountInput id="cashback-op-cap" v-model="form.perOperationCap" :calculator="false" />
        </FormField>
        <FormField for="cashback-month-cap" :label="t('cashbackRule.perMonthCap')" :error="checks.error('perMonthCap')">
          <AmountInput id="cashback-month-cap" v-model="form.perMonthCap" :calculator="false" />
        </FormField>
      </div>
      <FormField for="cashback-min" :label="t('cashbackRule.minPurchase')" :hint="t('cashbackRule.capsHint')" :error="checks.error('minPurchase')">
        <AmountInput id="cashback-min" v-model="form.minPurchase" :calculator="false" />
      </FormField>
      <FormField for="cashback-excluded" :label="t('cashbackRule.excluded')" :hint="t('cashbackRule.excludedHint')">
        <CategorySelect v-model="form.excluded" multiple :options="categoryChoices" />
      </FormField>
      <FormField for="cashback-pay-store" :label="t('cashbackRule.payStore')" :hint="t('cashbackRule.payStoreHint')">
        <StoreNodeSelect id="cashback-pay-store" v-model="form.payStoreId" :nodes="nodes" :empty-label="t('cashbackRule.sameCard')" />
      </FormField>
      <AssetInput v-model="form.payAsset" :label="t('cashbackRule.payAsset')" :placeholder="t('cashbackRule.sameAsset')" />
      <FormField for="cashback-delay" :label="t('cashbackRule.delay')" :hint="t('cashbackRule.delayHint')" :error="checks.error('delayDays')">
        <Input id="cashback-delay" v-model="form.delayDays" inputmode="numeric" placeholder="0" />
      </FormField>
    </div>
    <template v-if="props.store.cashback" #footer-end>
      <Button variant="outline" type="button" :disabled="save.isPending.value" data-cashback-remove @click="remove">
        {{ t('cashbackRule.remove') }}
      </Button>
    </template>
  </FormDialog>
</template>
