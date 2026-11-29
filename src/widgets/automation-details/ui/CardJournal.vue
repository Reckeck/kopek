<script setup lang="ts">
import { computed, ref, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { Check, ChevronRight, Clock, MessageCircleQuestion, Minus, ReceiptText, TriangleAlert } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { AutomationRunActions } from '@/features/automation-edit'
import { AutomationConfirmDialog } from '@/features/workflow-manage'
import { useStoreTree } from '@/shared/api/queries'
import { useHeldWhileClosed } from '@/shared/lib/close-reset'
import { openEntity } from '@/shared/lib/entity-link'
import { formatDayMonth } from '@/shared/lib/format'
import { journalDays, journalLink, journalOutcome } from '@/shared/lib/journal-run'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { ContextMenu, type UiAction } from '@/shared/ui/context-menu'
import { ListRow } from '@/shared/ui/list-row'

import { statusTone } from '../lib/card-view'
import { runNeedsAction } from '../lib/run-records'
import { useAutomationRunRecords } from '../model/use-automation-run-records'

/**
 * «Журнал» of a rule's card (boards 478859, 1032993): the last runs, the day, how it ended and the sum; «Все ›».
 * A row leads on (Q84): to the operation its run booked or to its «Записать?»; a back-dated run is titled by the day
 * it booked as of, the day it was recorded second.
 */
const props = defineProps<{ runs: JournalEntry[]; automationId: string | null; name: string }>()
const { t } = useI18n()
const records = useAutomationRunRecords(() => props.automationId)
const TONE_ICON: Record<string, Component> = { pos: Check, wrn: Clock, neg: TriangleAlert, mut: Minus }
const rows = computed(() =>
  props.runs.slice(0, 5).map((run) => {
    const record = records.value.get(run.id)
    const days = journalDays(run)
    const { key, params } = journalOutcome(run)
    const said = params ? t(key, params) : t(key)
    const subtitle = days.recorded ? `${said} · ${t('journalRun.recorded', { date: formatDayMonth(days.recorded) })}` : said
    return { run, link: journalLink(run), title: formatDayMonth(days.about), subtitle, waiting: runNeedsAction(record) ? record : null }
  }),
)
const iconOf = (run: JournalEntry) => TONE_ICON[statusTone(run.status)]

const tree = useStoreTree()
const stores = computed(() => new Map(flattenStoreTree(tree.data.value ?? []).map((node) => [node.store.id, node.store.name])))
const storeName = (id: string) => stores.value.get(id) ?? ''
const confirming = ref<JournalEntry | null>(null)
const confirmOpen = computed({
  get: () => confirming.value !== null,
  set: (value: boolean) => {
    if (!value) confirming.value = null
  },
})
const confirmShown = useHeldWhileClosed(confirmOpen, confirming)

function open(run: JournalEntry) {
  const link = journalLink(run)
  if (link.kind === 'question') confirming.value = run
  else if (link.kind === 'tx') openEntity({ kind: 'tx', id: link.id })
}
const actions = (run: JournalEntry): UiAction[] => {
  const link = journalLink(run)
  return [
    { id: 'tx', label: t('journalRun.openTx'), icon: ReceiptText, hidden: link.kind !== 'tx', run: () => open(run) },
    { id: 'question', label: t('journalRun.openQuestion'), icon: MessageCircleQuestion, hidden: link.kind !== 'question', run: () => open(run) },
  ]
}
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
      <li v-for="row in rows" :key="row.run.id" class="flex items-center gap-2" :class="row.waiting && 'pr-4'" data-automation-run :data-journal-row="row.run.status">
        <ContextMenu :actions="() => actions(row.run)">
          <Button
            variant="ghost"
            class="h-auto min-w-0 flex-1 justify-start gap-3 rounded-none py-0 pl-4 text-left font-normal whitespace-normal
              focus-visible:ring-inset focus-visible:ring-offset-0"
            :class="row.waiting ? 'pr-0' : 'pr-4'"
            :aria-label="`${row.title} · ${row.subtitle}`"
            :aria-disabled="row.link.kind === 'rule' || undefined"
            :data-journal-link="row.link.kind"
            @click="open(row.run)"
          >
            <ListRow :title="row.title" :subtitle="row.subtitle" :icon="iconOf(row.run)" size="large" class="min-w-0 flex-1">
              <template v-if="!row.waiting && row.run.money.amount && row.run.money.currency" #value>
                <Money
                  :class="row.run.status === 'done' && 'text-success'"
                  :amount="row.run.money.amount"
                  :currency="row.run.money.currency"
                  :decimals="Number.isInteger(Number(row.run.money.amount)) ? 0 : 2"
                  :at="row.run.at"
                />
              </template>
            </ListRow>
            <!-- Inside the row's button: the hover fills the whole row, the chevron included (owner, 29.11). -->
            <ChevronRight v-if="!row.waiting" class="size-4 shrink-0 text-muted-foreground" :class="row.link.kind === 'rule' && 'invisible'" />
          </Button>
        </ContextMenu>
        <AutomationRunActions v-if="row.waiting" :run="row.waiting" :name="props.name" />
      </li>
    </ul>
  </Card>
  <AutomationConfirmDialog v-model:open="confirmOpen" :entry="confirmShown" :store-name="storeName" />
</template>
