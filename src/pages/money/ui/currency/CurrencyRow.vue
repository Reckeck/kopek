<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { Button } from '@/shared/ui/button'
import { ProgressBar } from '@/shared/ui/progress-bar'

import { sharePct } from '../../model/use-currency-block'

/**
 * One currency of «По валютам»: the amount held in it, ≈ its worth in the budget currency (not for the budget currency
 * itself), a bar of its share and the percent; without a rate only the amount and «нет курса». The row opens the
 * currency's panel (`pick`); the chevron lists its accounts in place (`toggle`).
 */
const props = defineProps<{ row: CurrencyHolding; currency: string; selected: boolean; expanded: boolean }>()
const emit = defineEmits<{ pick: []; toggle: [] }>()
const { t } = useI18n()

const code = computed(() => props.row.currency.toUpperCase())
const pct = computed(() => sharePct(props.row.share))
const foreign = computed(() => props.row.currency !== props.currency)
</script>

<template>
  <li class="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center" :class="props.selected && 'bg-accent'" :data-currency-row="props.row.currency">
    <div class="relative grid min-h-12 min-w-0 gap-1.5 py-2 pr-1 pl-3">
      <Button
        variant="row"
        class="absolute inset-0 h-auto w-full rounded-none"
        :aria-label="code"
        :aria-pressed="props.selected"
        data-currency-pick
        @click="emit('pick')"
      />
      <div class="pointer-events-none flex min-w-0 items-baseline justify-between gap-3 text-sm">
        <Money class="min-w-0 truncate font-medium tabular-nums" :amount="props.row.amount" :currency="props.row.currency" :decimals="0" data-currency-amount />
        <span v-if="props.row.value === null" class="shrink-0 text-muted-foreground" data-currency-no-rate>{{ t('monthBudget.currencies.noRate') }}</span>
        <span v-else class="flex shrink-0 items-baseline gap-2 text-muted-foreground tabular-nums">
          <span v-if="foreign" data-currency-value>≈ <Money :amount="props.row.value" :currency="props.currency" :decimals="0" /></span>
          <span v-if="pct !== null" class="min-w-12 text-right whitespace-nowrap" data-currency-share>{{ t('monthBudget.currencies.share', { pct }) }}</span>
        </span>
      </div>
      <ProgressBar v-if="pct !== null" class="pointer-events-none" size="sm" :value="pct" />
    </div>
    <Button
      variant="ghost"
      size="icon"
      class="mr-1"
      :aria-label="t('monthBudget.currencies.accounts', { currency: code })"
      :aria-expanded="props.expanded"
      data-currency-expand
      @click="emit('toggle')"
    >
      <ChevronDown class="size-4 transition-transform" :class="props.expanded && 'rotate-180'" aria-hidden="true" />
    </Button>
    <ul v-if="props.expanded" class="col-span-2 grid min-w-0 gap-1 pr-14 pb-2 pl-6 text-sm" data-currency-accounts>
      <li v-for="account in props.row.accounts" :key="account.store_id" class="flex min-w-0 items-baseline justify-between gap-3" :data-currency-account="account.store_id">
        <span class="min-w-0 truncate text-muted-foreground">{{ account.name }}</span>
        <Money class="shrink-0 tabular-nums" :amount="account.amount" :currency="props.row.currency" :decimals="0" />
      </li>
    </ul>
  </li>
</template>
