<script setup lang="ts">
import { computed } from 'vue'
import { CalendarDays, Clock, RefreshCw } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { ListRow } from '@/shared/ui/list-row'

import type { ExpectedLine } from '@/entities/expected'

/**
 * One planned or in-transit item (boards «Account — planned and expected», «Portfolio — in transit», «Goal — expects
 * transit»): its mark, what and when, the signed sum and what the sum means here («ожидается» / «отложено»).
 */
const props = defineProps<{ line: ExpectedLine }>()
const icon = computed(() => ({ transit: Clock, planned: CalendarDays, refund: RefreshCw })[props.line.mark])
</script>

<template>
  <ListRow
    size="large"
    :title="props.line.title"
    :subtitle="props.line.subtitle"
    :icon="icon"
    :data-expected-row="props.line.id"
    :data-expected-overdue="props.line.overdue || undefined"
  >
    <template #value>
      <span class="flex flex-col items-end">
        <Money
          :amount="props.line.amount"
          :currency="props.line.currency"
          :decimals="Number.isInteger(props.line.amount) ? 0 : undefined"
          :flow="props.line.amount > 0 ? 'income' : undefined"
          signed
        />
        <span v-if="props.line.caption" class="text-xs text-muted-foreground">{{ props.line.caption }}</span>
      </span>
    </template>
  </ListRow>
</template>
