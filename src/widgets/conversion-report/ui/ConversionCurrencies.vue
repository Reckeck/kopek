<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { decimalAbs } from '@/shared/lib/decimal'
import { formatPct } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'

import { isGain } from '../lib/conversion-figures'

/**
 * One block per price currency, in the words and the order of the operation card: spent (the prices), the loss and its
 * percent of what was measured, the cashback, the total lost. A gain reads «Выгода» and «Итого выгода». A currency with
 * nothing measured yet shows only what was spent: the notes say why.
 */
defineProps<{ currencies: ConversionCurrency[] }>()
const { t } = useI18n()
const ROW = 'flex min-h-10.25 items-center justify-between gap-4 border-b border-border py-2.5 last:border-b-0'
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)] gap-3" data-conversion-currencies>
    <Card v-for="entry in currencies" :key="entry.currency" size="sm" :data-conversion-currency="entry.currency">
      <template #header>
        <div class="flex items-center justify-between gap-3">
          <p class="text-sm font-medium">{{ entry.currency.toUpperCase() }}</p>
          <p class="text-xs text-muted-foreground">{{ t('conversion.spentCount', { count: entry.operations }, entry.operations) }}</p>
        </div>
      </template>
      <dl class="grid text-sm">
        <div :class="ROW">
          <dt class="text-muted-foreground">{{ t('conversion.spent') }}</dt>
          <dd class="min-w-0 text-right font-medium" data-conversion-spent><Money :amount="entry.spent" :currency="entry.currency" :convert="false" /></dd>
        </div>
        <div v-if="entry.loss_percent" :class="ROW">
          <dt class="text-muted-foreground">{{ t(isGain(entry.loss) ? 'conversion.gain' : 'conversion.loss') }}</dt>
          <dd class="min-w-0 text-right font-medium" data-conversion-loss>
            <Money :amount="decimalAbs(entry.loss)" :currency="entry.currency" :convert="false" />
            <span v-if="entry.loss_percent" class="text-muted-foreground"> · {{ formatPct(decimalAbs(entry.loss_percent), { decimals: 1 }) }}</span>
          </dd>
        </div>
        <div v-if="entry.loss_percent" :class="ROW">
          <dt class="text-muted-foreground">{{ t('conversion.cashback') }}</dt>
          <dd class="min-w-0 text-right font-medium" data-conversion-cashback><Money :amount="entry.cashback" :currency="entry.currency" :convert="false" /></dd>
        </div>
        <div v-if="entry.loss_percent" :class="ROW">
          <dt class="text-muted-foreground">{{ t(isGain(entry.net_loss) ? 'conversion.netGain' : 'conversion.netLoss') }}</dt>
          <dd class="min-w-0 text-right font-medium" :class="isGain(entry.net_loss) ? 'text-success' : ''" data-conversion-net>
            <Money :amount="decimalAbs(entry.net_loss)" :currency="entry.currency" :convert="false" />
          </dd>
        </div>
      </dl>
    </Card>
  </div>
</template>
