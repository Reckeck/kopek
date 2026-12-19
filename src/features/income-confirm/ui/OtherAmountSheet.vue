<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Info } from 'lucide-vue-next'

import { Money, MoneyInput } from '@/entities/currency'
import { positiveAmount, useFormValidation } from '@/shared/lib/form'
import { Alert } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { ChoiceCard, ChoiceCards } from '@/shared/ui/choice-card'

import { differenceOf } from '../lib/difference'
import { type IncomeAsk, useConfirmIncome } from '../model/use-income-confirm'

/**
 * «Пришла другая сумма» (board Salary arrived — other amount): the amount that came, how it differs from the usual one,
 * and where a smaller amount's difference comes from — the card's remainder or every part alike. Books and distributes.
 */
const props = defineProps<{ ask: IncomeAsk }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()

const MODES = ['shrink_remainder', 'shrink_all'] as const
const amount = ref('')
const mode = ref<(typeof MODES)[number]>('shrink_remainder')

function pickMode(value: string | null) {
  const next = MODES.find((entry) => entry === value)
  if (next) mode.value = next
}
watch(open, (isOpen) => {
  if (!isOpen) return
  amount.value = props.ask.amount
  mode.value = 'shrink_remainder'
}, { immediate: true })
const difference = computed(() => differenceOf(props.ask.amount, amount.value))

const confirm = useConfirmIncome()
const form = useFormValidation(() => ({ amount: positiveAmount(amount.value) }), { resetOn: open })
function save() {
  confirm.mutate(
    { ask: props.ask, amount: amount.value, mode: difference.value?.side === 'less' ? mode.value : 'shrink_remainder' },
    { onSuccess: () => (open.value = false) },
  )
}
</script>

<template>
  <Dialog v-model:open="open" :title="t('incomeConfirm.otherTitle')" size="sheet" overlay="income-other-amount">
    <form id="income-other-amount" class="grid gap-3" data-income-other @submit.prevent="form.submit(save, $event)">
      <FormField for="income-other-amount-input" :error="form.error('amount')">
        <MoneyInput
          id="income-other-amount-input"
          v-model:amount="amount"
          :currency="props.ask.currency"
          fixed
          size="box"
          :invalid="Boolean(form.error('amount'))"
          :aria-label="t('incomeConfirm.amount')"
        />
      </FormField>
      <Alert v-if="difference" variant="warning" class="text-foreground" data-income-difference>
        <Info />
        <i18n-t :keypath="`incomeConfirm.${difference.side}`" tag="p">
          <template #by><Money :amount="difference.by" :currency="props.ask.currency" :decimals="0" /></template>
          <template #usual><Money :amount="props.ask.amount" :currency="props.ask.currency" :decimals="0" /></template>
        </i18n-t>
      </Alert>
      <template v-if="difference?.side === 'less'">
        <p class="text-sm text-muted-foreground">{{ t('incomeConfirm.whereFrom') }}</p>
        <ChoiceCards :model-value="mode" stacked :label="t('incomeConfirm.whereFrom')" data-income-mode @update:model-value="pickMode">
          <ChoiceCard
            v-for="entry in MODES"
            :id="`income-mode-${entry}`"
            :key="entry"
            :value="entry"
            variant="option"
            :title="t(`incomeConfirm.mode.${entry}`)"
            :description="t(`incomeConfirm.modeHint.${entry}`)"
          />
        </ChoiceCards>
      </template>
    </form>
    <template #footer>
      <Button size="lg" class="flex-1" form="income-other-amount" type="submit" :disabled="confirm.isPending.value" data-income-other-save>
        <i18n-t keypath="incomeConfirm.book">
          <template #amount><Money :amount="amount || '0'" :currency="props.ask.currency" :decimals="0" /></template>
        </i18n-t>
      </Button>
    </template>
  </Dialog>
</template>
