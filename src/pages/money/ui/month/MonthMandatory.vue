<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight, Plus } from 'lucide-vue-next'
import { RouterLink, useRouter } from 'vue-router'

import { Money } from '@/entities/currency'
import { useAreas } from '@/shared/lib/areas'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'

import { GROUP_KEYS, groupOf } from '../../lib/flow-view'
import { BILLS_TO, mandatoryTap } from '../../lib/mandatory-tap'
import type { MandatoryBlock } from '../../lib/month-blocks'
import type { BudgetPage } from '../../model/use-budget-page'
import FlowRow from '../flow/FlowRow.vue'
import MandatoryDays from './MandatoryDays.vue'
import TaxDueRow from './TaxDueRow.vue'

/**
 * M4, «Обязательные»: the total, paid and ahead, the day strip, the payments in day order and a tax due this month.
 * The head shows the whole group in the page's panel; a payment's row opens its editor and «+» a new one (D11, every
 * level), a utility's row the bills page (D12), any other row its detail panel. `closed`: the month is over (no
 * «впереди», no strip of upcoming days). The link to «Автоматизации» is the advanced level's.
 */
const props = defineProps<{ page: BudgetPage; flow: MonthFlow; block: MandatoryBlock; closed: boolean }>()
const { t } = useI18n()
const router = useRouter()
const areas = useAreas()

const whole = GROUP_KEYS.fixed ?? 'fixed'
const byKey = computed(() => new Map((groupOf(props.flow, 'fixed')?.rows ?? []).map((row) => [row.key, row])))
const rows = computed(() => props.block.rows.flatMap((row) => byKey.value.get(row.key) ?? []))
const firstDay = computed(() => (props.flow.running ? props.flow.days_elapsed : 1))
const strip = computed(() => !props.closed && Object.keys(props.block.dueDays).length > 0)

function tap(row: FlowRow) {
  const target = mandatoryTap(row)
  if (target.kind === 'payment') props.page.paymentOf(target.id)
  else if (target.kind === 'bills') void router.push(BILLS_TO)
  else props.page.pick(row.key)
}
</script>

<template>
  <Card class="min-w-0 gap-2" data-month-mandatory data-tour="month-mandatory">
    <section class="grid min-w-0 gap-2" data-flow-group="fixed" data-open>
      <div class="flex min-w-0 items-center gap-2" :data-flow-row="whole" :class="props.page.selected.value === whole && 'rounded-md bg-accent'">
        <Button
          variant="row"
          class="h-auto min-h-12 min-w-0 flex-1 justify-between gap-3 rounded-md px-1 py-2 text-left"
          :aria-pressed="props.page.selected.value === whole"
          data-flow-pick
          @click="props.page.pick(whole)"
        >
          <h2 class="truncate text-base font-semibold">{{ t('monthBudget.mandatory.title') }}</h2>
          <Money class="text-sm text-muted-foreground tabular-nums" :amount="props.block.total" :currency="props.flow.currency" :decimals="0" data-mandatory-total />
        </Button>
        <Button
          variant="outline"
          size="icon"
          class="shrink-0"
          :aria-label="t('monthBudget.mandatory.new')"
          :title="t('monthBudget.mandatory.new')"
          data-mandatory-new
          @click="props.page.openEditor(props.page.newRegularTo())"
        >
          <Plus />
        </Button>
      </div>
      <p class="px-1 text-sm text-muted-foreground" data-flow-caption>
        <i18n-t :keypath="props.closed ? 'monthBudget.mandatory.paidOnly' : 'monthBudget.mandatory.paidAhead'" tag="span">
          <template #paid><Money class="font-medium text-foreground" :amount="props.block.paid" :currency="props.flow.currency" :decimals="0" /></template>
          <template #ahead><Money :amount="props.block.ahead" :currency="props.flow.currency" :decimals="0" /></template>
        </i18n-t>
        <span v-if="props.block.overdueCount" class="text-destructive"> · {{ t('monthFlow.caption.overdue', { count: props.block.overdueCount }) }}</span>
      </p>
      <MandatoryDays
        v-if="strip"
        :days="props.block.dueDays"
        :from="firstDay"
        :to="props.flow.days_total"
        :today="props.flow.running ? props.flow.days_elapsed : null"
        :currency="props.flow.currency"
      />
      <ul class="divide-y divide-border overflow-clip rounded-md border border-border" data-flow-rows>
        <FlowRow
          v-for="row in rows"
          :key="row.key"
          :row="row"
          :name="props.page.rowName(row)"
          kind="fixed"
          :month="props.flow.month"
          :currency="props.flow.currency"
          :selected="props.page.selected.value === row.key"
          :scale="0"
          @pick="tap(row)"
        />
        <li v-if="!rows.length" class="px-3 py-3 text-sm text-muted-foreground" data-flow-none>{{ t('monthBudget.mandatory.none') }}</li>
      </ul>
      <TaxDueRow :month="props.flow.month" />
      <RouterLink
        v-if="areas.on.value.advanced"
        :to="{ name: 'automations' }"
        class="inline-flex items-center gap-0.5 justify-self-start px-1 pt-1 text-sm text-muted-foreground hover:text-foreground"
        data-mandatory-automations
      >
        {{ t('monthBudget.mandatory.automations') }}<ChevronRight class="size-4" />
      </RouterLink>
    </section>
  </Card>
</template>
