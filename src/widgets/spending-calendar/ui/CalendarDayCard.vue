<script setup lang="ts">
import { RouterLink } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { TransactionRow } from '@/entities/transaction'
import { formatDayMonth } from '@/shared/lib/format'
import { txId } from '@/shared/lib/transactions'
import { openTxDetails } from '@/shared/lib/tx-details'
import { Card } from '@/shared/ui/card'

/**
 * The chosen day (board 375046): «18 ноября», what each day may still spend («можно 2 840 ₽ ›», opens
 * the month's rest) and the day's operations, cut by the list's filters, in the list's rows (52 px, 64 on a phone); nothing under the head
 * until they arrive.
 */
const props = defineProps<{ date: string; currency: string; perDay: string | null; transactions: Transaction[] | undefined }>()
const { t } = useI18n()
</script>

<template>
  <Card flush class="overflow-hidden" data-calendar-day-list>
    <div class="flex items-center justify-between gap-3 px-4 pt-4 pb-2">
      <!-- The day's own screen (board 409200): its month's heat map and how the day compares. -->
      <h3 class="text-base font-medium">
        <RouterLink
          :to="{ name: 'transactions-day', params: { date: props.date } }"
          class="rounded-md hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          data-calendar-day-open
          data-tour="calendar-day-open"
        >
          {{ formatDayMonth(`${props.date}T12:00:00`) }}
        </RouterLink>
      </h3>
      <RouterLink
        v-if="props.perDay !== null"
        :to="{ name: 'money-month' }"
        class="inline-flex shrink-0 items-center gap-0.5 rounded-md text-sm font-medium text-muted-foreground hover:text-foreground
          focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        data-tour="calendar-balance"
      >
        {{ t('calendar.canToday') }}&nbsp;<Money :amount="props.perDay" :decimals="0" :currency="props.currency" :convert="false" />
        <ChevronRight class="size-4" />
      </RouterLink>
    </div>
    <p v-if="props.transactions && !props.transactions.length" class="px-4 pb-4 text-sm text-muted-foreground">{{ t('calendar.dayEmpty') }}</p>
    <div v-else-if="props.transactions" class="divide-y divide-border">
      <TransactionRow v-for="tx in props.transactions" :key="txId(tx)" class="px-4" :tx="tx" :dated="false" openable @open="openTxDetails(tx, props.transactions)" />
    </div>
  </Card>
</template>
