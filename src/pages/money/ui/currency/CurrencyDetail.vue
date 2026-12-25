<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { OperationsFeed } from '@/widgets/operations-feed'
import { EntityLink } from '@/shared/ui/entity-link'

/**
 * A currency's detail (Q7): how much is held in it and where — each account with its amount — then the operations
 * with a leg in this currency (`TxFilter.asset`), the newest first.
 */
const props = defineProps<{ row: CurrencyHolding; budgetCurrency: string; fill?: boolean }>()
const { t } = useI18n()
const code = computed(() => props.row.currency.toUpperCase())
const locked = computed(() => ({ asset: code.value }))
</script>

<template>
  <div class="flex min-h-0 min-w-0 flex-1 flex-col gap-4 py-4" data-currency-detail :data-currency-code="props.row.currency">
    <header class="grid min-w-0 gap-1 px-4 pr-14">
      <h2 class="text-lg font-medium" data-currency-detail-title>{{ t('monthBudget.currencies.detail.title', { currency: code }) }}</h2>
      <p class="flex min-w-0 flex-wrap items-baseline gap-x-2 text-sm text-muted-foreground tabular-nums">
        <Money class="font-medium text-foreground" :amount="props.row.amount" :currency="props.row.currency" :decimals="0" />
        <span v-if="props.row.value === null">{{ t('monthBudget.currencies.noRate') }}</span>
        <span v-else-if="props.row.currency !== props.budgetCurrency">≈ <Money :amount="props.row.value" :currency="props.budgetCurrency" :decimals="0" /></span>
      </p>
    </header>
    <section class="grid min-w-0 gap-2 px-4" data-currency-detail-accounts>
      <h3 class="text-sm font-medium">{{ t('monthBudget.currencies.detail.accounts') }}</h3>
      <ul class="grid min-w-0 gap-1.5 text-sm">
        <li
          v-for="account in props.row.accounts"
          :key="account.store_id"
          class="flex min-w-0 items-baseline justify-between gap-3"
          :data-currency-detail-account="account.store_id"
        >
          <EntityLink class="min-w-0 truncate" :target="{ kind: 'store', id: account.store_id }" :label="account.name" plain />
          <Money class="shrink-0 tabular-nums" :amount="account.amount" :currency="props.row.currency" :decimals="0" />
        </li>
      </ul>
    </section>
    <OperationsFeed
      :title="t('monthBudget.currencies.detail.operations', { currency: code })"
      :locked="locked"
      :filters="['period', 'search']"
      :rows="10"
      bare
      :fill="props.fill"
      pad="panel"
      day-last
      counted
      :empty-title="t('monthBudget.currencies.detail.noOperations')"
      data-currency-feed
    />
  </div>
</template>
