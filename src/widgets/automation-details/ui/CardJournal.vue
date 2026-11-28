<script setup lang="ts">
import { computed, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { Check, ChevronRight, Clock, Minus, TriangleAlert } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { AutomationRunActions } from '@/features/automation-edit'
import { formatDayMonth } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'
import { IconBadge } from '@/shared/ui/icon-badge'

import { statusTone } from '../lib/card-view'
import { runNeedsAction } from '../lib/run-records'
import { useAutomationRunRecords } from '../model/use-automation-run-records'

/** «Журнал» of a rule's card (boards 478859, 1032993): the last runs, the day, how it ended and the sum; «Все ›». */
const props = defineProps<{ runs: JournalEntry[]; automationId: string | null; name: string }>()
const { t } = useI18n()
const records = useAutomationRunRecords(() => props.automationId)
const TONE_ICON: Record<string, Component> = { pos: Check, wrn: Clock, neg: TriangleAlert, mut: Minus }
const rows = computed(() =>
  props.runs.slice(0, 5).map((run) => {
    const record = records.value.get(run.id)
    return { run, waiting: runNeedsAction(record) ? record : null, icon: TONE_ICON[statusTone(run.status)] }
  }),
)
const LINK = `inline-flex shrink-0 items-center gap-0.5 rounded-md text-sm text-muted-foreground hover:text-foreground
  pointer-coarse:-my-2.5 pointer-coarse:py-2.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none`
</script>

<template>
  <Card flush class="overflow-hidden" data-automation-runs>
    <div class="flex items-center justify-between gap-3 px-4 pt-4 pb-2">
      <h3 class="text-base font-medium">{{ t('automations.tab.journal') }}</h3>
      <RouterLink :to="{ name: 'automations-journal' }" :class="LINK">{{ t('automationCard.allRuns') }}<ChevronRight class="size-4" /></RouterLink>
    </div>
    <p v-if="!rows.length" class="px-4 pb-4 text-sm text-muted-foreground">{{ t('automationCard.noRuns') }}</p>
    <ul class="divide-y divide-border">
      <li v-for="{ run, waiting, icon } in rows" :key="run.id" class="flex items-center gap-3 px-4 py-3" data-automation-run>
        <IconBadge :icon="icon" size="md" />
        <span class="min-w-0 flex-1">
          <span class="block text-base font-medium">{{ formatDayMonth(run.at) }}</span>
          <span class="block truncate text-sm text-muted-foreground">
            {{ t(`automations.status.${run.status}`) }}<template v-if="run.as_of"> · {{ t('backdate.asOf', { date: formatDayMonth(run.as_of) }) }}</template>
          </span>
        </span>
        <AutomationRunActions v-if="waiting" :run="waiting" :name="props.name" />
        <Money
          v-else-if="run.money.amount && run.money.currency"
          class="shrink-0 text-base font-medium"
          :class="run.status === 'done' && 'text-success'"
          :amount="run.money.amount"
          :currency="run.money.currency"
          :decimals="Number.isInteger(Number(run.money.amount)) ? 0 : 2"
          :at="run.at"
        />
      </li>
    </ul>
  </Card>
</template>
