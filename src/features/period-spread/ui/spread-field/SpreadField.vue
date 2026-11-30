<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { CalendarDays, ChevronRight } from 'lucide-vue-next'

import { decimalCmp, parseDecimal } from '@/shared/lib/decimal'
import { Money } from '@/entities/currency'
import { periodMonths, sharesFitPeriod, spreadMessage, spreadProblem, spreadRest, wholeMonthHint } from '@/entities/operation-period'
import { AdaptivePanel } from '@/shared/ui/adaptive-panel'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'

import SpreadEditor from './SpreadEditor.vue'

/**
 * «Разнести по месяцам» of a period over several months (B6, B7): while there is no spread, the hint says the budget
 * counts the whole amount in the month of the money date and the dashed chip offers the spread; a spread shows as
 * «Поровну · 12 мес.». The sheet (a popover on a desktop) takes the mode and the shares; «Готово» refuses manual
 * shares that do not add up (the message stays in the sheet), «Не разносить» removes the spread. `row` is the line of
 * «Изменить операцию».
 */
const props = defineProps<{
  amount: string
  currency: string
  asset: AssetIdent | null
  period: OpPeriod
  moneyDate: string
  row?: boolean
  rowClass?: string
}>()
const spread = defineModel<Spread | null>('spread', { required: true })
const { t } = useI18n()
const open = ref(false)
const draft = ref<Spread>({ mode: 'even', shares: [] })
const tried = ref(false)
watch(open, (isOpen) => {
  if (!isOpen) return
  tried.value = false
  draft.value = spread.value ? { mode: spread.value.mode, shares: spread.value.shares.map((share) => ({ ...share })) } : { mode: 'even', shares: [] }
})

const positive = computed(() => {
  const amount = parseDecimal(props.amount)
  return amount !== null && decimalCmp(amount, '0') === 1
})
/** What the shares on screen leave of the amount (the badge «осталось разнести»). */
const rest = computed(() =>
  positive.value && sharesFitPeriod(props.period, draft.value.shares) ? spreadRest(props.amount, draft.value.shares) : null,
)
const full = computed(() => rest.value !== null && decimalCmp(rest.value, '0') === 0)
const problem = computed(() => spreadProblem(props.amount, props.period, draft.value))
const message = computed(() => {
  if (!tried.value) return undefined
  if (!positive.value) return t('spread.needAmount')
  return problem.value ? spreadMessage(problem.value, props.amount, draft.value.shares, props.currency, t) : undefined
})
const value = computed(() =>
  spread.value ? t('spread.summary', { mode: t(`spread.mode.${spread.value.mode}`), count: periodMonths(props.period).length }) : '',
)
const trigger = computed(() => {
  if (props.row) return [props.rowClass, 'flex-1']
  return ['h-9 gap-1.5 rounded-full px-3 text-sm font-normal [&_svg]:size-4', spread.value ? '' : 'border-dashed bg-card text-muted-foreground']
})

function done() {
  tried.value = true
  if (!positive.value || problem.value) return
  spread.value = draft.value
  open.value = false
}
function remove() {
  spread.value = null
  open.value = false
}
</script>

<template>
  <AdaptivePanel v-model:open="open" :title="t('spread.title')" overlay="period-spread" show-title>
    <template #trigger>
      <Button type="button" :variant="props.row ? 'ghost' : spread ? 'default' : 'outline'" :class="trigger" data-spread-chip data-tour="quick-spread">
        <span v-if="props.row" class="shrink-0 text-body text-muted-foreground">{{ t('spread.row') }}</span>
        <CalendarDays v-else aria-hidden="true" />
        <span :class="props.row ? 'ml-auto min-w-0 truncate text-right text-body font-medium' : 'truncate'">
          {{ props.row ? value || t('spread.none') : value || t('spread.open') }}
        </span>
        <ChevronRight v-if="props.row" class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Button>
    </template>
    <SpreadEditor v-model="draft" :amount="props.amount" :currency="props.currency" :asset="props.asset" :period="props.period" :error="message" />
    <template #footer>
      <div class="grid w-full gap-2">
        <div class="flex min-h-6 items-center text-sm" data-spread-rest>
          <Badge v-if="full" variant="secondary">{{ t('spread.full') }}</Badge>
          <span v-else-if="rest !== null && !message" class="text-muted-foreground">
            {{ t('spread.rest') }} <Money :amount="rest" :currency="props.currency" />
          </span>
        </div>
        <p v-if="message" class="text-sm text-destructive" role="alert" data-spread-error>{{ message }}</p>
        <div class="grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" :disabled="!spread" data-spread-remove @click="remove">{{ t('spread.remove') }}</Button>
          <Button type="button" data-spread-done @click="done">{{ t('spread.done') }}</Button>
        </div>
      </div>
    </template>
  </AdaptivePanel>
  <p v-if="!props.row && !spread" class="basis-full text-xs text-muted-foreground" data-period-hint>
    {{ wholeMonthHint(props.moneyDate, t) }}
  </p>
</template>
