<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { Button } from '@/shared/ui/button'

import { lowView } from '../../lib/plan-draft'

/**
 * The phone's pinned summary of the plan (budget rework 5.3): the day's allowance, was → will be, and the lowest
 * balance ahead in two lines; a tap opens the chart and the table under it.
 */
const props = defineProps<{ preview: PlanPreview; open: boolean }>()
const emit = defineEmits<{ toggle: [] }>()
const { t } = useI18n()
const low = computed(() => lowView(props.preview.lowest_after))
const moved = computed(() => Number(props.preview.before.per_day) !== Number(props.preview.after.per_day))
</script>

<template>
  <Button
    variant="ghost"
    class="h-auto min-h-11 w-full justify-between gap-3 rounded-lg bg-muted px-3 py-2 text-left font-normal"
    :aria-expanded="props.open"
    data-plan-summary
    @click="emit('toggle')"
  >
    <span class="grid min-w-0 gap-0.5 text-sm tabular-nums">
      <span class="truncate">
        {{ t('budgetSheets.plan.after.per_day') }}
        <template v-if="moved"><Money class="text-muted-foreground" :amount="props.preview.before.per_day" :currency="props.preview.currency" :decimals="0" /> → </template>
        <Money class="font-medium" :amount="props.preview.after.per_day" :currency="props.preview.currency" :decimals="0" />
      </span>
      <span class="truncate" :class="low.short ? 'text-destructive' : 'text-muted-foreground'">
        <i18n-t :keypath="low.short ? 'budgetSheets.plan.low.short' : 'budgetSheets.plan.low.ok'" tag="span">
          <template #amount><Money :amount="Math.abs(low.balance)" :currency="props.preview.currency" :decimals="0" /></template>
          <template #day>{{ low.day }}</template>
        </i18n-t>
      </span>
    </span>
    <ChevronDown class="size-4 shrink-0 text-muted-foreground transition-transform duration-(--motion-base)" :class="props.open && 'rotate-180'" />
  </Button>
</template>
