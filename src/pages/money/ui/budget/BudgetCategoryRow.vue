<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { PaceBar } from '@/widgets/budget-sheets'
import { Money } from '@/entities/currency'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { Sparkline } from '@/shared/ui/sparkline'

import { deltaPct, deltaTone, fillPct } from '../../lib/budget-page'
import { CATEGORY_COLUMNS } from './category-columns'

/**
 * A row of «Категории»: the name, the spending against the limit on a bar with the even-pace tick (or «без лимита» that
 * opens the limits), the forecast against the usual month, six months in a line and the forecast to the month's end.
 * The row is one tap target that picks the category; «без лимита» sits above it. A phone folds it into two lines.
 */
const props = defineProps<{ row: BudgetCategory; name: string; currency: string; pace?: number; selected: boolean }>()
const emit = defineEmits<{ pick: []; limit: [] }>()
const { t } = useI18n()

const limited = computed(() => props.row.limit !== null)
const over = computed(() => limited.value && Number(props.row.spent) > Number(props.row.limit))
const heading = computed(() => limited.value && Number(props.row.forecast) > Number(props.row.limit))
const rest = computed(() => Math.abs(Number(props.row.limit) - Number(props.row.spent)))
const pct = computed(() => (Number(props.row.spent) > 0 ? deltaPct(props.row.forecast, props.row.avg3) : null))
const tone = computed(() => deltaTone(pct.value))
const TONE_CLASS = { bad: 'text-destructive', good: 'text-success', neutral: 'text-muted-foreground' } as const
const pctText = computed(() => (pct.value === null ? '' : `${pct.value > 0 ? '+' : pct.value < 0 ? '−' : ''}${Math.abs(pct.value)}%`))
const barTone = computed(() => (over.value ? 'destructive' : heading.value ? 'warning' : 'primary'))
</script>

<template>
  <li
    :class="[
      'relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 px-1 py-3 md:py-2.5',
      CATEGORY_COLUMNS,
      props.selected && 'bg-accent',
    ]"
    :data-category-row="props.row.category_id"
  >
    <Button
      v-if="props.row.category_id"
      variant="row"
      class="absolute inset-0 h-auto w-full rounded-none"
      :aria-label="props.name"
      :aria-pressed="props.selected"
      data-category-pick
      @click="emit('pick')"
    />
    <div class="pointer-events-none grid min-w-0 gap-0.5">
      <span class="text-sm font-medium" data-category-name>{{ props.name }}</span>
      <span v-if="pctText" :class="cn('text-xs md:hidden', TONE_CLASS[tone])">{{ t('budgetPage.cat.vsUsual', { pct: pctText }) }}</span>
    </div>
    <div class="pointer-events-none order-last col-span-2 min-w-0 md:order-none md:col-span-1">
      <template v-if="limited">
        <PaceBar :value="fillPct(props.row.spent, props.row.limit)" :tone="barTone" :pace="props.pace" :label="props.name" />
        <p class="mt-1 text-xs text-muted-foreground">
          <i18n-t keypath="budgetPage.cat.of" tag="span">
            <template #spent><Money :amount="props.row.spent" :currency="props.currency" :decimals="0" /></template>
            <template #limit><Money :amount="props.row.limit ?? '0'" :currency="props.currency" :decimals="0" /></template>
          </i18n-t>
          ·
          <i18n-t :keypath="over ? 'budgetPage.cat.over' : 'budgetPage.cat.left'" tag="span" :class="over && 'text-destructive'">
            <template #amount><Money :amount="rest" :currency="props.currency" :decimals="0" /></template>
          </i18n-t>
        </p>
      </template>
      <p v-else class="text-sm text-muted-foreground">
        <Money :amount="props.row.spent" :currency="props.currency" :decimals="0" /> ·
        <Button variant="link" class="pointer-events-auto relative z-10 h-auto p-0 text-sm" data-category-no-limit @click="emit('limit')">
          {{ t('budgetPage.cat.noLimit') }}
        </Button>
      </p>
    </div>
    <span :class="cn('pointer-events-none hidden text-sm tabular-nums md:block', TONE_CLASS[tone])" data-category-delta>{{ pctText }}</span>
    <div class="pointer-events-none hidden md:block" aria-hidden="true">
      <Sparkline :values="props.row.months" :area="false" :tone="heading ? 'over' : 'actual'" class="h-6" />
    </div>
    <span :class="cn('pointer-events-none text-right text-sm font-medium tabular-nums md:text-right', heading && 'text-destructive')" data-category-forecast>
      <span class="mr-1 text-xs font-normal text-muted-foreground md:hidden">{{ t('budgetPage.cat.forecastShort') }}</span>
      <Money :amount="props.row.forecast" :currency="props.currency" :decimals="0" />
    </span>
  </li>
</template>
