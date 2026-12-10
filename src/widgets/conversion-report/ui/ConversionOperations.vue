<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { TransactionRow } from '@/entities/transaction'
import { decimalAbs } from '@/shared/lib/decimal'
import { formatPct } from '@/shared/lib/format'
import { openTxDetails } from '@/shared/lib/tx-details'
import { Skeleton } from '@/shared/ui/skeleton'

import { isGain } from '../lib/conversion-figures'

/**
 * The payments, dearest first (the report's order): the shared operation row, and under it its loss and percent — or why
 * there is none (an approximate charge, a day without a rate). A tap opens the card, where the charge can be corrected.
 */
defineProps<{ operations: ConversionOperation[]; rows: Map<string, Transaction>; loading: boolean }>()
const { t } = useI18n()
</script>

<template>
  <section class="grid grid-cols-[minmax(0,1fr)]" data-conversion-operations data-tour="conversion-operations">
    <p class="text-xs text-muted-foreground">{{ t('conversion.operations') }}</p>
    <Skeleton v-if="loading && !rows.size" class="h-32 w-full" />
    <ul v-else class="divide-y divide-border">
      <template v-for="operation in operations" :key="operation.tx_id">
        <li
          v-if="rows.get(operation.tx_id)"
          data-conversion-row
          :data-conversion-status="operation.status"
          :data-tx-id="operation.tx_id"
          :data-price-currency="operation.price_currency"
        >
          <TransactionRow :tx="rows.get(operation.tx_id) as Transaction" openable @open="openTxDetails" />
          <p class="-mt-1 pb-2 text-right text-xs tabular-nums" data-conversion-row-note>
            <template v-if="operation.status === 'measured' && operation.loss && operation.loss_percent">
              <i18n-t
                :keypath="isGain(operation.loss) ? 'conversion.row.gain' : 'conversion.row.loss'"
                tag="span"
                :class="isGain(operation.loss) ? 'text-success' : 'text-warning'"
              >
                <template #amount><Money :amount="decimalAbs(operation.loss)" :currency="operation.price_currency" :convert="false" /></template>
                <template #percent>{{ formatPct(decimalAbs(operation.loss_percent), { decimals: 1 }) }}</template>
              </i18n-t>
            </template>
            <span v-else-if="operation.status === 'estimated'" class="text-muted-foreground">{{ t('conversion.row.estimated') }}</span>
            <span v-else class="text-muted-foreground">{{ t('conversion.row.noRate') }}</span>
          </p>
        </li>
      </template>
    </ul>
  </section>
</template>
