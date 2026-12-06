<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { Button } from '@/shared/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/shared/ui/collapsible'
import { ProgressBar } from '@/shared/ui/progress-bar'

import { GROUP_KEYS, deviationScale, fillPct, groupAhead, sortedRows, todayPct, wholeRow } from '../../lib/flow-view'
import type { BudgetPage } from '../../model/use-budget-page'
import BasisWas from '../BasisWas.vue'
import FlowRow from './FlowRow.vue'

/**
 * One part of the month's flow: its name, "actual of planned" and a bar of it; it opens in place into its rows
 * (a phone keeps one group open). The flexible group starts with the row of the whole group and sorts its
 * categories by the excess over the usual spending; «Лимиты» and «Цели» sit in the heads of their groups.
 */
const props = defineProps<{ page: BudgetPage; flow: MonthFlow; group: FlowGroup }>()
const { t } = useI18n()

const kind = computed(() => props.group.kind)
const open = computed({
  get: () => props.page.isOpen(kind.value),
  set: (value: boolean) => props.page.setOpen(kind.value, value),
})
const rows = computed(() => (kind.value === 'flexible' ? sortedRows(props.group.rows, 'deviation') : props.group.rows))
const scale = computed(() => deviationScale(props.group.rows))
const ahead = computed(() => groupAhead(props.group))
const over = computed(() => kind.value === 'flexible' && Number(props.group.actual) > Number(props.group.planned))
const whole = computed(() => {
  const key = GROUP_KEYS[kind.value]
  return key && kind.value === 'flexible' && props.group.rows.length > 1 ? key : null
})
const ACTION: Partial<Record<FlowGroupKind, 'limits' | 'goals'>> = { flexible: 'limits', put_aside: 'goals' }
const action = computed(() => ACTION[kind.value])
const TRIGGER = [
  'relative grid h-auto min-h-12 min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)] items-center justify-stretch',
  'gap-x-2 gap-y-0.5 rounded-md px-1 py-2 text-left md:grid-cols-[auto_minmax(0,1fr)_auto]',
]
const plain = computed(() => kind.value === 'other')
</script>

<template>
  <Collapsible v-model:open="open" as="section" class="min-w-0" :data-flow-group="kind" :data-open="open || undefined">
    <div class="flex min-w-0 items-center gap-2">
      <CollapsibleTrigger as-child>
        <Button variant="row" :class="TRIGGER" data-flow-toggle>
          <ChevronRight class="size-4 text-muted-foreground transition-transform duration-(--motion-base)" :class="open && 'rotate-90'" />
          <span class="truncate text-sm font-semibold tracking-wide uppercase">{{ t(`monthFlow.group.${kind}`) }}</span>
          <span class="col-start-2 min-w-0 truncate text-sm font-normal text-muted-foreground md:col-start-3 md:text-right" data-flow-caption>
            <template v-if="plain">
              {{ t('monthFlow.caption.other') }} · <Money class="font-medium text-foreground" :amount="props.group.actual" :currency="props.flow.currency" :decimals="0" />
            </template>
            <template v-else>
              <i18n-t :keypath="`monthFlow.caption.${kind}`" tag="span">
                <template #actual><Money class="font-medium text-foreground" :amount="props.group.actual" :currency="props.flow.currency" :decimals="0" bare /></template>
                <template #planned><Money :amount="props.group.planned" :currency="props.flow.currency" :decimals="0" /></template>
              </i18n-t>
              <span v-if="ahead.overdue" class="text-destructive"> · {{ t('monthFlow.caption.overdue', { count: ahead.overdue }) }}</span>
              <span v-else-if="ahead.ahead"> · {{ t('monthFlow.caption.ahead', { count: ahead.ahead }) }}</span>
            </template>
          </span>
          <BasisWas class="right-1 bottom-1 md:bottom-auto" :amount="props.group.actual" :currency="props.flow.currency" />
        </Button>
      </CollapsibleTrigger>
      <Button v-if="action === 'limits'" variant="outline" size="sm" class="shrink-0" data-bar="limits" data-tour="flow-limits" @click="props.page.sheets.show('limits')">
        {{ t('budgetTabs.action.limits') }}
      </Button>
      <Button v-if="action === 'goals'" variant="outline" size="sm" class="shrink-0" data-bar="goals" @click="props.page.sheets.show('goals')">
        {{ t('budgetTabs.action.goals') }}
      </Button>
    </div>
    <ProgressBar
      v-if="!plain"
      class="mx-1 mb-1"
      size="sm"
      :value="fillPct(props.group.actual, props.group.planned)"
      :tone="over ? 'destructive' : 'primary'"
      :marker="kind === 'flexible' ? todayPct(props.flow) : undefined"
    />
    <CollapsibleContent>
      <ul class="mt-1 mb-2 divide-y divide-border overflow-hidden rounded-md border border-border" data-flow-rows>
        <FlowRow
          v-if="whole"
          :row="wholeRow(props.group, whole)"
          :name="t('monthFlow.row.allFlexible')"
          :kind="kind"
          :month="props.flow.month"
          :currency="props.flow.currency"
          :selected="props.page.selected.value === whole"
          :scale="0"
          @pick="props.page.pick(whole)"
        />
        <FlowRow
          v-for="row in rows"
          :key="row.key"
          :row="row"
          :name="props.page.rowName(row)"
          :kind="kind"
          :month="props.flow.month"
          :currency="props.flow.currency"
          :selected="props.page.selected.value === row.key"
          :scale="scale"
          @pick="props.page.pick(row.key)"
        />
        <li v-if="!rows.length" class="px-3 py-3 text-sm text-muted-foreground" data-flow-none>{{ t(`monthFlow.none.${kind}`) }}</li>
      </ul>
    </CollapsibleContent>
  </Collapsible>
</template>
