<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { X } from 'lucide-vue-next'

import { depositTermsOf, rateError, withRate } from '@/entities/store'
import { required, useFormValidation } from '@/shared/lib/form'
import { formatDate } from '@/shared/lib/format'
import { localDate } from '@/shared/lib/planning'
import { AmountInput } from '@/shared/ui/amount-input'
import { Button } from '@/shared/ui/button'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'

import { useDepositTermsSave } from '../../model/use-deposit'

/**
 * Q69 «Ставка»: the account's rate history and «Новая ставка с …» — a changed rate is a new row from its day, so the
 * interest before it stays at the old one. A row of the history can go (a mistake); the save sends the whole history.
 */
const props = defineProps<{ store: Store }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const save = useDepositTermsSave()

const history = ref<RatePeriod[]>([])
const from = ref('')
const rate = ref('')
watch(open, (now) => {
  if (!now) return
  history.value = [...depositTermsOf(props.store).rates]
  from.value = localDate(new Date())
  rate.value = ''
})
const form = useFormValidation(
  () => ({
    // With a history the new rate may stay empty (only a row removed); with none it is the first rate.
    rate: rate.value.trim() || !history.value.length ? rateError(rate.value) : null,
    from: rate.value.trim() ? required(from.value) : null,
  }),
  { resetOn: open },
)

const rateLabel = computed(() => (history.value.length ? t('depositTerms.newRate') : t('deposit.rate')))

function submit() {
  const terms = depositTermsOf(props.store)
  const rates = rate.value.trim() ? withRate(history.value, from.value, rate.value) : history.value
  if (JSON.stringify(rates) === JSON.stringify(terms.rates)) {
    open.value = false
    return
  }
  save.mutate(
    { input: { store_id: props.store.id, terms: { ...terms, rates } }, before: props.store.deposit ?? null },
    { onSuccess: () => (open.value = false) },
  )
}
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="deposit-rates"
    form-id="deposit-rates"
    size="sm"
    :title="t('depositTerms.ratesTitle')"
    :pending="save.isPending.value"
    @submit="form.submit(submit, $event)"
  >
    <div class="grid gap-4" data-deposit-rates>
      <div v-if="history.length" class="grid divide-y divide-border rounded-lg border border-border px-3">
        <div v-for="period in history" :key="period.from" class="flex min-h-10 items-center gap-3 text-sm" data-deposit-rate-row>
          <span class="flex-1 text-muted-foreground">{{ t('depositTerms.since', { date: formatDate(period.from) }) }}</span>
          <span class="font-medium tabular-nums">{{ t('depositTerms.percent', { rate: period.rate }) }}</span>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            :aria-label="t('deposit.removeRate')"
            @click="history = history.filter((entry) => entry.from !== period.from)"
          >
            <X />
          </Button>
        </div>
      </div>
      <FormField for="deposit-rate" :label="rateLabel" :info="t('depositInfo.rate')" :required="!history.length" :error="form.error('rate')" :hint="t('deposit.ratesHint')">
        <AmountInput id="deposit-rate" v-model="rate" :decimals="3" :calculator="false">
          <template #suffix>%</template>
        </AmountInput>
      </FormField>
      <FormField for="deposit-rate-from" :label="t('deposit.rateFrom')" :error="form.error('from')">
        <DateTimePicker id="deposit-rate-from" v-model="from" required :invalid="Boolean(form.error('from'))" />
      </FormField>
    </div>
  </FormDialog>
</template>
