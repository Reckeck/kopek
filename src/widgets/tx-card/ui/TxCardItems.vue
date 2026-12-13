<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { decimalCmp, decimalSub } from '@/shared/lib/decimal'
import { EntityLink } from '@/shared/ui/entity-link'

/**
 * «Что купили» of an expense in its card (purchase-items W1.6): a line per item with its price in the price currency
 * (the receipt's, else the paid asset) and «Остальное» when the items cost less than the purchase. Nothing without items.
 * A line of a product of the directory names it as a link to its page (W2.5).
 */
const props = defineProps<{ tx: Transaction }>()
const { t } = useI18n()

const payment = computed(() => ('payment' in props.tx ? props.tx.payment : null))
const items = computed(() => payment.value?.meta.items ?? [])
const currency = computed(() => payment.value?.meta.receipt?.currency ?? payment.value?.asset.symbol ?? '')
const rest = computed(() => {
  const total = payment.value?.meta.receipt?.amount ?? payment.value?.amount
  if (!total || !items.value.length) return null
  const left = items.value.reduce<string | null>((sum, item) => (sum === null ? null : decimalSub(sum, item.price)), total)
  return left && decimalCmp(left, '0') === 1 ? left : null
})
</script>

<template>
  <section v-if="items.length" class="grid gap-1" data-tx-card-items data-tour="tx-card-items">
    <h3 class="pt-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">{{ t('opCard.items.title') }}</h3>
    <dl class="grid text-sm">
      <div
        v-for="(item, index) in items"
        :key="index"
        class="flex min-h-10.25 items-center justify-between gap-4 border-b border-border py-2.5"
        data-tx-card-item
      >
        <dt class="min-w-0 break-words" :class="!item.title && 'text-muted-foreground'">
          <EntityLink
            v-if="item.product_id"
            :target="{ kind: 'product', id: item.product_id }"
            :label="item.title"
            :menu="false"
            data-tx-card-item-product
          />
          <template v-else>{{ item.title || t('opCard.items.unnamed', { number: index + 1 }) }}</template>
        </dt>
        <dd class="shrink-0 text-right font-medium"><Money :amount="item.price" :currency="currency" /></dd>
      </div>
      <div v-if="rest" class="flex min-h-10.25 items-center justify-between gap-4 py-2.5" data-tx-card-items-rest>
        <dt class="text-muted-foreground">{{ t('opCard.items.rest') }}</dt>
        <dd class="shrink-0 text-right font-medium text-muted-foreground"><Money :amount="rest" :currency="currency" /></dd>
      </div>
    </dl>
  </section>
</template>
