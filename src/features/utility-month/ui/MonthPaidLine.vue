<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight, Check } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { formatDayMonth } from '@/shared/lib/format'
import { txId } from '@/shared/lib/transactions'
import { EntityLink } from '@/shared/ui/entity-link'

/** «✓ оплачено 17.11 · 18 000 ฿ · Bangkok Bank · операция ›» (mockup U3): an item paid for the month, nothing to type. */
const props = defineProps<{ tx: Transaction | null; account: string; amount: string; currency: string }>()
const { t } = useI18n()
const day = computed(() => (props.tx && 'payment' in props.tx ? formatDayMonth(props.tx.payment.meta.timestamp) : ''))
</script>

<template>
  <p class="flex min-h-5 flex-wrap items-center gap-x-1.5 text-sm" data-month-paid>
    <span class="inline-flex items-center gap-1 font-medium text-success"><Check class="size-4" aria-hidden="true" />{{ t('utilityMonth.paidOn') }}</span>
    <span class="tabular-nums text-muted-foreground">
      {{ day }} · <Money :amount="props.amount" :currency="props.currency" :decimals="0" /><template v-if="props.account"> · {{ props.account }}</template>
    </span>
    <EntityLink v-if="props.tx" :target="{ kind: 'tx', id: txId(props.tx) }" plain class="inline-flex items-center text-sm" data-month-paid-link>
      {{ t('utilityMonth.operation') }}<ChevronRight class="size-4" aria-hidden="true" />
    </EntityLink>
  </p>
</template>
