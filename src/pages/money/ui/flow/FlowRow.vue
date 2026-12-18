<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatDayMonthShort } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'

import { useReportBasisStore } from '@/shared/store'

import { deviation, rowAmount, rowPending } from '../../lib/flow-view'
import { useBasisDiff } from '../../model/use-basis-diff'
import BasisWas from '../BasisWas.vue'
import FlowDeviation from './FlowDeviation.vue'

/**
 * A row of a flow group: a payment or an income with its day and state («ожидается» rows are lighter), a category
 * with its limit and how far it is from the usual spending to the same day (a diverging bar), or the whole group («Все необязательные
 * траты»). The amount is in the budget currency; a row in another currency adds its own. The row is one tap target
 * that opens its detail.
 */
const props = defineProps<{
  row: FlowRow
  name: string
  kind: FlowGroupKind
  month: string
  currency: string
  selected: boolean
  /** The widest deviation among the group's rows: the scale of the bars. */
  scale: number
}>()
const emit = defineEmits<{ pick: [] }>()
const { t } = useI18n()

const reading = useReportBasisStore()
const basisDiff = useBasisDiff()
/** The other reading's sum of this row when it differs: what the switch would change here. */
const otherSum = computed(() => basisDiff.value?.rows[props.row.key] ?? null)
const otherBasis = computed(() => (reading.basis === 'period' ? 'money_date' : 'period'))
const pending = computed(() => rowPending(props.row))
const amount = computed(() => rowAmount(props.row))
const dayText = computed(() => {
  const iso = props.row.occurrence?.date ?? (props.row.day ? `${props.month}-${String(props.row.day).padStart(2, '0')}` : null)
  return iso ? formatDayMonthShort(`${iso.slice(0, 10)}T12:00:00`) : ''
})
const state = computed(() => {
  if (props.row.status === 'ahead') return t('monthFlow.status.ahead')
  if (props.row.status === 'overdue') return t('monthFlow.status.overdue')
  if (props.row.status === 'done' && props.row.source !== 'category') return t(`monthFlow.status.done.${props.kind}`)
  return ''
})
const category = computed(() => props.row.source === 'category' && props.kind === 'flexible')
const limited = computed(() => props.row.limit !== null)
const over = computed(() => limited.value && Number(props.row.actual) > Number(props.row.limit))
const heading = computed(() => limited.value && Number(props.row.forecast ?? 0) > Number(props.row.limit))
const away = computed(() => (category.value ? deviation(props.row) : null))
const foreign = computed(
  () => props.row.native !== null && props.row.native.currency.toLowerCase() !== props.currency.toLowerCase(),
)
</script>

<template>
  <li
    :class="[
      'relative grid min-h-12 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-3 py-2',
      category && 'md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(8rem,auto)]',
      props.selected && 'bg-accent',
    ]"
    :data-flow-row="props.row.key"
    :data-flow-status="props.row.status"
  >
    <Button
      variant="row"
      class="absolute inset-0 h-auto w-full rounded-none"
      :aria-label="props.name"
      :aria-pressed="props.selected"
      data-flow-pick
      @click="emit('pick')"
    />
    <div class="pointer-events-none grid min-w-0 gap-0.5">
      <span class="text-sm break-words" :class="pending ? 'text-muted-foreground' : 'font-medium'" data-flow-name>{{ props.name }}</span>
      <span v-if="dayText || state" class="truncate text-xs text-muted-foreground" data-flow-state>
        {{ dayText }}<template v-if="dayText && state"> · </template>
        <span :class="props.row.status === 'overdue' && 'text-destructive'">{{ state }}</span>
      </span>
      <template v-else-if="category">
        <i18n-t v-if="limited" keypath="monthFlow.row.ofLimit" tag="span" class="truncate text-xs" :class="over ? 'text-destructive' : 'text-muted-foreground'" data-flow-limit>
          <template #limit><Money :amount="props.row.limit" :currency="props.currency" :decimals="0" /></template>
        </i18n-t>
        <span v-else class="truncate text-xs text-muted-foreground" data-flow-no-limit>{{ t('monthFlow.row.noLimit') }}</span>
        <FlowDeviation v-if="away !== null" class="md:hidden" :value="away" :scale="props.scale" :currency="props.currency" :bar="false" />
      </template>
    </div>
    <div v-if="category" class="pointer-events-none hidden min-w-0 md:grid">
      <FlowDeviation v-if="away !== null" :value="away" :scale="props.scale" :currency="props.currency" />
    </div>
    <div class="pointer-events-none relative grid justify-items-end gap-0.5 text-right">
      <BasisWas class="top-0 right-0" :amount="props.row.actual" :currency="props.currency" />
      <span class="text-sm tabular-nums" :class="pending ? 'text-muted-foreground' : 'font-medium'" data-flow-amount>
        <Money :amount="amount" :currency="props.currency" :decimals="0" />
      </span>
      <span v-if="foreign && props.row.native" class="text-xs text-muted-foreground" data-flow-native>
        <Money :amount="props.row.native.amount" :currency="props.row.native.currency.toLowerCase()" :decimals="0" />
      </span>
      <i18n-t
        v-else-if="category && props.row.forecast !== null"
        keypath="monthFlow.row.toEnd"
        tag="span"
        class="text-xs"
        :class="heading ? 'text-destructive' : 'text-muted-foreground'"
        data-flow-forecast
      >
        <template #amount><Money :amount="props.row.forecast" :currency="props.currency" :decimals="0" /></template>
      </i18n-t>
      <span v-if="otherSum !== null" class="text-xs text-muted-foreground" data-flow-other>
        {{ t(`reportBasis.short.${otherBasis}`) }}: <Money :amount="otherSum" :currency="props.currency" :decimals="0" />
      </span>
    </div>
  </li>
</template>
