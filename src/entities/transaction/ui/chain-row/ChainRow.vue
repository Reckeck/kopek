<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowLeftRight } from 'lucide-vue-next'

import { currencySymbol, pluralForm } from '@/shared/lib/format'
import { useIsPhone } from '@/shared/lib/phone'
import { useTxContext } from '@/shared/lib/tx-context'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { IconBadge } from '@/shared/ui/icon-badge'

import { chainTitle, chainView } from '../../lib/chain'
import { TX_TAG_CLASS } from '../transaction-row/transaction-row.constants'
import ChainSteps from './ChainSteps.vue'

/**
 * Operations of one chain as one row (a chain without an exchange reads «Связанные операции · N») (boards 371259, 372261): «Обмен ₽ → USDT» with its loss, through
 * whom and in how many steps, what it got. A tap unfolds the steps; a tap on the unfolded row opens the chain.
 */
const props = defineProps<{ flow: FlowSummary; open: boolean }>()
const emit = defineEmits<{ toggle: []; chain: []; step: [tx: Transaction] }>()
/** An amount with its currency: the host draws it (an entity does not import `currency`). */
defineSlots<{ money?(props: { amount: number; currency: string; decimals?: number }): unknown }>()

const { t, locale } = useI18n()
const phone = useIsPhone()
const context = useTxContext()
const view = computed(() => chainView(props.flow))
const title = computed(() => chainTitle(view.value, t, currencySymbol))
const line = computed(() =>
  [
    view.value.contactId ? t('chain.through', { name: context.contactName(view.value.contactId) }) : null,
    t(`chain.steps.${pluralForm(view.value.steps, locale.value)}`, { count: view.value.steps }),
  ]
    .filter(Boolean)
    .join(' · '),
)
const links = computed(() => view.value.counted)
const related = computed(() => view.value.related)
</script>

<template>
  <div data-tx-chain data-tour="tx-chain">
    <div class="relative flex items-center gap-3 py-2" :class="phone ? 'min-h-16 text-base' : 'min-h-13 text-sm'">
      <Button
        variant="ghost"
        size="block"
        class="absolute inset-0 rounded-none p-0 hover:bg-transparent active:bg-transparent"
        :aria-label="title"
        :aria-expanded="props.open"
        data-tx-chain-open
        @click="props.open ? emit('chain') : emit('toggle')"
      />
      <IconBadge :icon="ArrowLeftRight" size="row" tone="neutral" class="pointer-events-none relative" />
      <div class="pointer-events-none relative min-w-0 flex-1">
        <div class="flex min-w-0 items-center gap-2 overflow-hidden">
          <span class="max-w-full shrink-0 truncate font-medium">{{ title }}</span>
          <Badge v-if="view.loss > 0" variant="secondary" :class="TX_TAG_CLASS" data-tx-chain-loss>
            {{ t('chain.loss') }}&nbsp;<slot name="money" :amount="view.loss" :currency="props.flow.currency" :decimals="0" />
          </Badge>
        </div>
        <p class="truncate text-muted-foreground" :class="phone ? 'text-sm' : 'text-xs'">{{ line }}</p>
      </div>
      <span v-if="view.got" class="pointer-events-none relative shrink-0 font-medium tabular-nums">
        <slot name="money" :amount="view.got.amount" :currency="view.got.symbol" :decimals="Number.isInteger(view.got.amount) ? 0 : undefined" />
      </span>
    </div>
    <template v-if="props.open">
      <ChainSteps class="mb-2" :links="links" @open="emit('step', $event)" />
      <ChainSteps v-if="related.length" class="mb-2 opacity-70" :links="related" @open="emit('step', $event)" />
    </template>
  </div>
</template>
