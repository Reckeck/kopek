<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatQuantity } from '@/shared/lib/format'

/**
 * «Налоги по чеку» of a payment in its card (receipt-tax-cashback M3): a row per line, `НДС 7 % · включён` and its
 * amount in the currency of the receipt (the paid asset when there is no receipt). A breakdown of what was paid.
 */
const props = defineProps<{ tx: Transaction }>()
const { t } = useI18n()

const payment = computed(() => ('payment' in props.tx ? props.tx.payment : null))
const lines = computed(() => payment.value?.meta.tax?.purchase ?? [])
const currency = computed(() => payment.value?.meta.receipt?.currency ?? payment.value?.asset.symbol ?? '')

function nameOf(line: PurchaseTax): string {
  const name = line.label.trim() || t(`purchaseTax.kind.${line.kind}`)
  return line.percent ? `${name} ${formatQuantity(line.percent, 2)} %` : name
}

function basisOf(line: PurchaseTax): string {
  return line.basis === 'on_top' ? t('purchaseTax.basisOnTop') : t('purchaseTax.basisIncluded')
}
</script>

<template>
  <dl v-if="lines.length" class="grid border-t border-border text-sm" data-tx-card-taxes data-tour="tx-card-taxes">
    <div
      v-for="(line, index) in lines"
      :key="index"
      class="flex min-h-10.25 items-center justify-between gap-4 border-b border-border py-2.5 last:border-b-0"
      data-tx-card-tax
    >
      <dt class="min-w-0 text-muted-foreground">
        <span class="break-words">{{ nameOf(line) }}</span>
        <span> · {{ basisOf(line) }}</span>
      </dt>
      <dd class="shrink-0 text-right font-medium"><Money :amount="line.amount" :currency="currency" /></dd>
    </div>
  </dl>
</template>
