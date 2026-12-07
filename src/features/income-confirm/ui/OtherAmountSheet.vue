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
import { Label } from '@/shared/ui/label'
import { RadioGroup, RadioGroupItem } from '@/shared/ui/radio-group'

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
        <RadioGroup v-model="mode" class="grid gap-0" :aria-label="t('incomeConfirm.whereFrom')" data-income-mode>
          <Label
            v-for="entry in MODES"
            :key="entry"
            :for="`income-mode-${entry}`"
            class="flex min-h-12 cursor-pointer items-center justify-between gap-3 border-b border-border py-2.5"
          >
            <span class="grid gap-0.5">
              <span class="text-base font-medium">{{ t(`incomeConfirm.mode.${entry}`) }}</span>
              <span class="text-sm font-normal text-muted-foreground">{{ t(`incomeConfirm.modeHint.${entry}`) }}</span>
            </span>
            <RadioGroupItem :id="`income-mode-${entry}`" :value="entry" class="size-6" />
          </Label>
        </RadioGroup>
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
