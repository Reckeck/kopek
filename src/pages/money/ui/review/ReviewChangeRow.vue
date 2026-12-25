<script setup lang="ts">
import { Money } from '@/entities/currency'
import { formatPct } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { Delta } from '@/shared/ui/delta'
import { useI18n } from 'vue-i18n'

import type { CategoryChange } from '../../lib/review-changes'

/**
 * One row of «Что изменилось к …»: the category's name and its change, then «было → стало». A parent and a subcategory
 * are drawn alike; the click picks the row's category (the host opens it in the page's panel).
 */
const props = defineProps<{ change: CategoryChange; label: string; currency: string; picked: boolean }>()
const emit = defineEmits<{ pick: [] }>()
const { t } = useI18n()
</script>

<template>
  <Button
    variant="row"
    :class="[
      'grid h-auto min-h-10 min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 rounded-md px-0 py-1.5 text-left text-sm font-normal whitespace-normal',
      props.picked && 'bg-accent',
    ]"
    :aria-pressed="props.picked"
    data-change-pick
    @click="emit('pick')"
  >
    <span class="truncate">{{ props.label }}</span>
    <span v-if="props.change.deltaPct === null" class="text-right text-xs text-muted-foreground" data-change-delta>
      {{ t('budgetReview.mid.changes.new') }}
    </span>
    <Delta
      v-else
      class="text-right"
      :value="props.change.delta"
      :text="formatPct(Math.abs(props.change.deltaPct), { decimals: 0 })"
      inverse
      data-change-delta
    />
    <span class="col-span-2 flex min-w-0 flex-wrap items-baseline gap-x-1 text-xs text-muted-foreground tabular-nums" data-change-was-now>
      <Money :amount="props.change.was" :currency="props.currency" :decimals="0" />
      <span aria-hidden="true">→</span>
      <span class="sr-only">{{ t('budgetReview.mid.changes.now') }}</span>
      <Money class="text-foreground" :amount="props.change.now" :currency="props.currency" :decimals="0" />
    </span>
  </Button>
</template>
