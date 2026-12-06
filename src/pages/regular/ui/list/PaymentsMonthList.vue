<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ChevronRight, Repeat } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { EmptyState } from '@/shared/ui/empty-state'
import { ListRow } from '@/shared/ui/list-row'
import { SectionState } from '@/shared/ui/section-state'

import type { RegularRow } from '../../lib/payments-month'
import { usePaymentsMonth } from '../../model/use-payments-month'

/**
 * «Платежи» › the list (budget rework W2): this month's scheduled payments by day — «оплачено» once one has run — with
 * their count and sum in the head. A row opens the payment's form; «Новый платёж» is in the page's toolbar.
 */
const { t } = useI18n()
const view = usePaymentsMonth()

const when = (row: RegularRow) => {
  const day = t('payments.day', { day: row.day })
  return row.paid ? `${day} · ${t('payments.paid')}` : day
}
</script>

<template>
  <Card flush class="overflow-hidden" data-regular-menu data-tour="payments-list">
    <div class="px-4 pt-4 pb-2">
      <div class="grid min-w-0">
        <h3 class="truncate text-base font-medium">{{ t('payments.monthTitle') }}</h3>
        <p class="text-sm text-muted-foreground" data-payments-total>
          <template v-if="view.total.value.count">
            {{ t('payments.count', { count: view.total.value.count }) }}
            <template v-if="view.total.value.sum">
              ·
              <Money :amount="view.total.value.sum" :currency="view.total.value.currency" :decimals="0" />
              <template v-if="view.total.value.other"> + …</template>
            </template>
          </template>
          <template v-else>{{ t('payments.noneShort') }}</template>
        </p>
      </div>
    </div>
    <SectionState :error="view.list.error.value" :loading="view.list.isPending.value" skeleton="list" compact @retry="view.list.refetch()">
      <div v-if="view.rows.value.length" class="divide-y divide-border">
        <Button
          v-for="row in view.rows.value"
          :key="row.item.id"
          variant="ghost"
          size="block"
          class="w-full gap-3 rounded-none px-4 py-0 font-normal"
          data-regular-item
          @click="view.open(view.editorOf(row.item))"
        >
          <ListRow class="min-w-0 flex-1" size="large" :title="row.item.name" :subtitle="when(row)" :icon="Repeat">
            <template #value>
              <Money :amount="Math.abs(Number(row.item.amount))" :currency="row.item.asset?.symbol ?? view.currency.value" :decimals="0" />
            </template>
          </ListRow>
          <ChevronRight class="size-4.5 shrink-0 text-tertiary" />
        </Button>
      </div>
      <EmptyState v-else class="border-transparent bg-transparent" :icon="Repeat" :title="t('payments.none')" :description="t('payments.noneHint')" data-payments-empty />
    </SectionState>
  </Card>
</template>
