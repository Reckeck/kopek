<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ShoppingCart } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { categoryIcon } from '@/shared/lib/category-icons'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { ListRow } from '@/shared/ui/list-row'
import { SectionState } from '@/shared/ui/section-state'

import type { PurchaseRow } from '../lib/event-rows'
import { splitLabel } from '../lib/event-text'
import type { SharedEventData } from '../model/use-shared-event'

/**
 * «Покупки» (boards 850508, 852491: rows 64 tall, a 36 px icon circle, title 16, line 14, sum 16): what was bought, by
 * whom and on whom it is shared. A row opens its purchase (board 850764, «покупка → Event purchase»).
 */
const props = defineProps<{ data: SharedEventData }>()
const emit = defineEmits<{ open: [itemId: string]; add: [] }>()
const { t } = useI18n()

const ROW_CLASS = 'flex w-full items-center rounded-none px-4 py-0 text-left hover:bg-muted/50'
const lineOf = (row: PurchaseRow) => {
  const split = splitLabel(row.split, row.among)
  return `${row.buyers.map((buyer) => props.data.buyerName(buyer)).join(', ')} · ${t(split.key, { count: split.count })}`
}
const iconOf = (row: PurchaseRow) => (row.category ? categoryIcon(row.category) : ShoppingCart)
</script>

<template>
  <SectionState
    :loading="props.data.query.isPending.value"
    :error="props.data.query.error.value"
    :empty="!props.data.purchases.value.length"
    :empty-title="t('eventScreen.noPurchases')"
    :empty-description="t('eventScreen.noPurchasesHint')"
    :empty-icon="ShoppingCart"
    :rows="3"
    @retry="props.data.query.refetch()"
  >
    <template #empty>
      <Button data-event-first-purchase @click="emit('add')">{{ t('eventScreen.addPurchase') }}</Button>
    </template>
    <Card flush class="overflow-hidden" data-event-purchases>
      <div class="divide-y divide-border">
        <Button
          v-for="row in props.data.purchases.value"
          :key="row.id"
          variant="ghost"
          size="block"
          :class="ROW_CLASS"
          :data-event-purchase="row.id"
          @click="emit('open', row.id)"
        >
          <ListRow class="min-w-0 flex-1" size="large" :title="row.title" :subtitle="lineOf(row)" :icon="iconOf(row)">
            <template #value><Money :amount="row.cost" :currency="props.data.currency.value" :decimals="0" /></template>
          </ListRow>
        </Button>
      </div>
    </Card>
  </SectionState>
</template>
