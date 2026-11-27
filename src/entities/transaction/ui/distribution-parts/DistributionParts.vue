<script setup lang="ts">
import { computed } from 'vue'

import { useIsPhone } from '@/shared/lib/phone'
import { Button } from '@/shared/ui/button'
import { IconBadge } from '@/shared/ui/icon-badge'

import { PART_ICON, movedParts, partPlace, useDistributionNames } from '../../lib/distribution'

/**
 * The parts of a distributed income under its row (board 454015, «Linked operations» branch): a line down
 * from the income's icon, one row per part with what it is, where it went and its plain sum (it is not
 * spent, the day's total leaves it out). A part opens the transfer it made when the list has it, else
 * the income.
 */
const props = defineProps<{ income: Transaction; parts: DistributionPart[]; transfers: Map<string, Transaction> }>()
const emit = defineEmits<{ open: [tx: Transaction] }>()
/** An amount with its currency: the host draws it (an entity does not import `currency`). */
defineSlots<{ money?(props: { amount: number; currency: string; decimals?: number }): unknown }>()

const phone = useIsPhone()
const names = useDistributionNames()
const body = computed(() => ('topup' in props.income ? props.income.topup : null))
const rows = computed(() =>
  movedParts(props.parts).map((part, index) => {
    const effect = part.effect
    const transfer = effect && 'transfer' in effect ? props.transfers.get(effect.transfer.tx_id) : undefined
    return { key: `${index}`, part, icon: PART_ICON[partPlace(part)], transfer }
  }),
)
</script>

<template>
  <div v-if="body" class="ms-[2.125rem] me-4 border-s border-border ps-3" data-tx-parts>
    <div class="divide-y divide-border">
      <div v-for="row in rows" :key="row.key" class="relative flex items-center gap-3 py-2" :class="phone ? 'min-h-16 text-base' : 'min-h-13 text-sm'" data-tx-part>
        <Button
          variant="ghost"
          size="block"
          class="absolute inset-0 rounded-none p-0 hover:bg-transparent active:bg-transparent"
          :aria-label="names.title(row.part)"
          @click="emit('open', row.transfer ?? props.income)"
        />
        <IconBadge :icon="row.icon" size="row" tone="neutral" class="pointer-events-none relative" />
        <div class="pointer-events-none relative min-w-0 flex-1">
          <p class="truncate font-medium">{{ names.title(row.part) }}</p>
          <p class="truncate text-muted-foreground" :class="phone ? 'text-sm' : 'text-xs'">{{ names.line(row.part, body.store_id) }}</p>
        </div>
        <span class="pointer-events-none relative shrink-0 font-medium text-muted-foreground tabular-nums">
          <slot name="money" :amount="Number(row.part.amount)" :currency="body.asset.symbol" :decimals="0" />
        </span>
      </div>
    </div>
  </div>
</template>
