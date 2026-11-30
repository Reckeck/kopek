<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { Card } from '@/shared/ui/card'

import { useExpectedAround } from '../model/use-expected-around'

/**
 * «Что будет на счёте» (board «Account — planned and expected»): the balance now, then after each open item by its
 * latest date — the band «после поступления» of the account. Nothing open in its currency, no card.
 */
const props = defineProps<{ storeId: string; balance: number; currency: string }>()
const { t } = useI18n()
const { steps } = useExpectedAround(() => [props.storeId])
const rows = computed(() => steps(props.balance, props.currency))
</script>

<template>
  <Card v-if="rows.length" flush class="overflow-hidden" data-balance-steps>
    <h3 class="flex min-h-14 items-center px-4 pt-2 text-base font-medium">{{ t('expected.account.steps') }}</h3>
    <dl class="divide-y divide-border border-t border-border text-sm">
      <div class="flex items-center justify-between gap-3 px-4 py-3">
        <dt class="text-muted-foreground">{{ t('expected.account.now') }}</dt>
        <dd class="font-medium"><Money :amount="props.balance" :currency="props.currency" :decimals="Number.isInteger(props.balance) ? 0 : undefined" /></dd>
      </div>
      <div v-for="row in rows" :key="row.id" class="flex items-center justify-between gap-3 px-4 py-3" :data-balance-step="row.id">
        <dt class="min-w-0 truncate text-muted-foreground">{{ row.label }}</dt>
        <dd class="font-medium"><Money :amount="row.balance" :currency="props.currency" :decimals="Number.isInteger(row.balance) ? 0 : undefined" /></dd>
      </div>
    </dl>
  </Card>
</template>
