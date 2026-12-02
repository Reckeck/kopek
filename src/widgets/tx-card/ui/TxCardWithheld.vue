<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatQuantity } from '@/shared/lib/format'
import { grossOf, rateOf } from '@/shared/lib/withheld'

/**
 * The tax withheld from an income in its card (receipt-tax-cashback M4, D17): `Начислено · Налог 13 % · Пришло`. What
 * arrived is the operation's amount (the budget counts it); gross and the rate are derived from it.
 */
const props = defineProps<{ tx: Transaction }>()
const { t } = useI18n()

const income = computed(() => ('topup' in props.tx ? props.tx.topup : null))
const withheld = computed(() => income.value?.meta.tax?.withheld ?? null)
const gross = computed(() => (income.value && withheld.value ? grossOf(income.value.amount, withheld.value.amount) : null))
const rate = computed(() => (income.value && withheld.value ? rateOf(income.value.amount, withheld.value.amount) : null))
const shown = computed(() => Boolean(income.value && withheld.value && gross.value && Number(withheld.value.amount) > 0))
const taxName = computed(() => {
  const kind = withheld.value ? t(`withheld.kind.${withheld.value.kind}`) : ''
  return rate.value ? `${kind} ${formatQuantity(rate.value, 2)} %` : kind
})
</script>

<template>
  <dl v-if="shown && income && withheld && gross" class="grid border-t border-border text-sm" data-tx-card-withheld data-tour="tx-card-withheld">
    <div class="flex min-h-10.25 items-center justify-between gap-4 border-b border-border py-2.5">
      <dt class="shrink-0 text-muted-foreground">{{ t('withheld.card.gross') }}</dt>
      <dd class="min-w-0 text-right font-medium" data-tx-card-withheld-gross><Money :amount="gross" :currency="income.asset.symbol" /></dd>
    </div>
    <div class="flex min-h-10.25 items-center justify-between gap-4 border-b border-border py-2.5">
      <dt class="min-w-0 break-words text-muted-foreground" data-tx-card-withheld-kind>{{ taxName }}</dt>
      <dd class="shrink-0 whitespace-nowrap text-right font-medium" data-tx-card-withheld-tax>
        −<Money :amount="withheld.amount" :currency="income.asset.symbol" />
      </dd>
    </div>
    <div class="flex min-h-10.25 items-center justify-between gap-4 py-2.5">
      <dt class="shrink-0 text-muted-foreground">{{ t('withheld.card.arrived') }}</dt>
      <dd class="min-w-0 text-right font-medium" data-tx-card-withheld-net><Money :amount="income.amount" :currency="income.asset.symbol" /></dd>
    </div>
  </dl>
</template>
