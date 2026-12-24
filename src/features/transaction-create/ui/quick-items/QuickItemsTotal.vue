<script setup lang="ts">
import { computed, inject } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatPct } from '@/shared/lib/format'

import { isForeignPayment } from '../../lib/foreign-charge'
import { conversionLoss, itemsRest, itemsTotal } from '../../lib/purchase-items'
import { pricesSum, savedOf } from '../../lib/purchase-items-discount'
import type { QuickFormState } from '../../lib/quick-form'
import { QUICK_FOREIGN } from '../../model/use-quick-foreign'

/**
 * Under the lines of «Что купили» (purchase-items W1.4): the total after the discounts, «Сэкономлено» when any came off, «Остальное» of the purchase, and what the conversion
 * cost — the loss, a gain, the estimate of the charge or that the day has no rate. After a failed save the error is here.
 */
const props = defineProps<{ error?: string }>()
const form = defineModel<QuickFormState>('form', { required: true })
const { t } = useI18n()
const foreign = inject(QUICK_FOREIGN)
const code = computed(() => foreign?.items.code.value ?? '')
const sum = computed(() => itemsTotal(form.value))
const saved = computed(() => savedOf(pricesSum(form.value.items), sum.value))
const rest = computed(() => itemsRest(form.value))

const note = computed(() => {
  if (!isForeignPayment(form.value) || !foreign || !sum.value) return null
  const rate = foreign.rate.value
  if (!rate) return { key: 'quickItems.noRate' }
  if (!form.value.chargedOwn) {
    const proposal = foreign.proposal.value
    return proposal ? { key: 'quickItems.estimate', amount: proposal, currency: foreign.chargeCode.value } : null
  }
  const loss = conversionLoss(form.value.amount, form.value.charged, rate)
  if (!loss) return null
  return {
    key: loss.gain ? 'quickItems.gain' : 'quickItems.loss',
    amount: loss.amount.replace(/^-/, ''),
    currency: code.value,
    percent: formatPct(loss.percent.replace(/^-/, ''), { decimals: 1 }),
  }
})
</script>

<template>
  <div class="grid gap-1 tabular-nums">
    <p class="flex items-baseline justify-between gap-3 text-base font-semibold" data-quick-items-total>
      <span>{{ t('quickItems.total') }}</span>
      <Money :amount="sum || '0'" :currency="code" />
    </p>
    <p v-if="saved" class="flex items-baseline justify-between gap-3 text-sm text-success" data-quick-items-saved>
      <span>{{ t('quickItems.discount.saved') }}</span>
      <Money :amount="saved" :currency="code" />
    </p>
    <p v-if="rest" class="flex items-baseline justify-between gap-3 text-sm text-muted-foreground" data-quick-items-rest>
      <span>{{ t('quickItems.rest') }}</span>
      <Money :amount="rest" :currency="code" />
    </p>
    <p v-if="props.error" class="text-xs text-destructive" role="alert" data-quick-items-error>{{ props.error }}</p>
    <p v-if="note" class="text-xs text-muted-foreground" data-quick-items-note>
      <i18n-t v-if="note.amount" :keypath="note.key" tag="span">
        <template #amount><Money :amount="note.amount" :currency="note.currency ?? ''" /></template>
        <template #percent>{{ note.percent }}</template>
      </i18n-t>
      <template v-else>{{ t(note.key) }}</template>
    </p>
  </div>
</template>
