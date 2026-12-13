<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { Button } from '@/shared/ui/button'

import { groupOf, splitParts } from '../../lib/flow-view'

/**
 * Q1 «Where does this month's money go?»: the income cut into its uses on one bar — mandatory, put aside, flexible
 * and «прочее» when it has money. A part is as wide as its share and filled by what is already done; under the bar each
 * part says "actual of planned", and a tap on it opens its group below.
 */
const props = defineProps<{ flow: MonthFlow }>()
const emit = defineEmits<{ open: [kind: FlowGroupKind] }>()
const { t } = useI18n()

const income = computed(() => groupOf(props.flow, 'income'))
const parts = computed(() => splitParts(props.flow))
/** A part's colour: the legend dot and the done share are the full colour, the rest of the part a faint wash of it. */
const FILL: Record<string, string> = {
  fixed: 'bg-warning',
  put_aside: 'bg-success',
  flexible: 'bg-primary',
  other: 'bg-muted-foreground',
}
const TRACK: Record<string, string> = {
  fixed: 'bg-warning/25',
  put_aside: 'bg-success/25',
  flexible: 'bg-primary/20',
  other: 'bg-muted-foreground/25',
}
</script>

<template>
  <section v-if="income && parts.length" class="grid min-w-0 gap-2" data-flow-split data-tour="flow-split">
    <div class="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
      <h2 class="text-base font-medium">{{ t('monthFlow.split.title') }}</h2>
      <i18n-t keypath="monthFlow.split.income" tag="p" class="text-sm text-muted-foreground" :data-split-income="income.planned">
        <template #planned><Money class="font-medium text-foreground" :amount="income.planned" :currency="props.flow.currency" :decimals="0" /></template>
        <template #actual><Money :amount="income.actual" :currency="props.flow.currency" :decimals="0" /></template>
      </i18n-t>
    </div>
    <!-- One bar of coloured parts: equal gaps, one height, the outer ends round and the joins barely; a tiny part keeps
         a visible width and the others give it up. -->
    <div class="flex h-3 min-w-0 gap-1" aria-hidden="true" data-split-bar>
      <span
        v-for="part in parts"
        :key="part.kind"
        class="relative block h-full min-w-3 overflow-hidden rounded-xs first:rounded-l-full last:rounded-r-full"
        :class="TRACK[part.kind]"
        :style="{ flex: `${part.share} 1 0` }"
      >
        <span
          class="absolute inset-0 origin-left transition-transform duration-(--motion-base) ease-out motion-reduce:transition-none"
          :class="FILL[part.kind]"
          :style="{ transform: `scaleX(${part.fill / 100})` }"
          data-flow-fill
        />
      </span>
    </div>
    <div class="grid min-w-0 gap-x-1 gap-y-1" :class="parts.length > 3 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'">
      <Button
        v-for="part in parts"
        :key="part.kind"
        variant="row"
        class="grid h-auto min-h-11 min-w-0 content-center justify-stretch gap-0 rounded-md px-1.5 py-1 text-left"
        :data-split-part="part.kind"
        @click="emit('open', part.kind)"
      >
        <span class="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          <span class="size-2 shrink-0 rounded-full" :class="FILL[part.kind]" aria-hidden="true" />
          <span class="truncate">{{ t(`monthFlow.split.${part.kind}`) }} · {{ Math.round(part.share) }} %</span>
        </span>
        <i18n-t keypath="monthFlow.split.of" tag="span" class="truncate text-sm font-normal text-muted-foreground tabular-nums">
          <template #actual><Money class="font-medium text-foreground" :amount="part.actual" :currency="props.flow.currency" :decimals="0" compact bare /></template>
          <template #planned><Money :amount="part.planned" :currency="props.flow.currency" :decimals="0" compact /></template>
        </i18n-t>
      </Button>
    </div>
  </section>
</template>
