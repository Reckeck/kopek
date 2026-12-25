<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'

import { RunAmountSheet, useRunActions } from '@/features/automation-book-skipped'
import { AutomationConfirmDialog } from '@/features/workflow-manage'
import { useJournal } from '@/widgets/automation-list'
import { WorkflowQueue } from '@/widgets/workflow-queue'
import { call } from '@/shared/api/ipc'
import { useStoreTree } from '@/shared/api/queries'
import { useHeldWhileClosed } from '@/shared/lib/close-reset'
import { openEntity } from '@/shared/lib/entity-link'
import { journalLink } from '@/shared/lib/journal-run'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { WORKFLOW_KEYS } from '@/shared/lib/workflow'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { groupByDay, JOURNAL_SHOWS, type JournalDay, type JournalShow, shows } from '../model/journal-days'
import JournalRow from './journal/JournalRow.vue'

/**
 * «Журнал» (boards 1032412 desktop, 485619 phone): what ran, by day, the newest first; the chips
 * narrow it to what waits for the user or what broke (`?show=`). Operations a scheme queued for a
 * «да» are not runs: they wait under the days.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const journal = useJournal()
const queue = useQuery({ queryKey: WORKFLOW_KEYS.queue, queryFn: () => call<QueuedActions[]>('list_workflow_queue') })
const tree = useStoreTree()
const stores = computed(() => new Map(flattenStoreTree(tree.data.value ?? []).map((node) => [node.store.id, node.store.name])))
const storeName = (id: string) => stores.value.get(id) ?? ''

const show = computed<JournalShow>({
  get: () => (JOURNAL_SHOWS.includes(route.query.show as JournalShow) ? (route.query.show as JournalShow) : 'all'),
  set: (value) => void router.replace({ query: { ...route.query, show: value === 'all' ? undefined : value } }),
})
const days = computed(() => groupByDay((journal.data.value ?? []).filter((entry) => shows(entry, show.value))))
/** One reading column everywhere (owner, 28.11): the chips, then the days newest first, then the queue. */
const columns = computed(() => [days.value])
const dayTitle = (day: JournalDay) =>
  'relative' in day.label ? t(`automations.journal.${day.label.relative}`) : day.label.day

/** The run the confirm dialog is open for: a run waiting for `Yes`. */
const confirming = ref<JournalEntry | null>(null)
const confirmOpen = computed({
  get: () => confirming.value !== null,
  set: (value: boolean) => {
    if (!value) confirming.value = null
  },
})
/** The closing dialog keeps its run on screen while it slides away. */
const confirmShown = useHeldWhileClosed(confirmOpen, confirming)

/** A run that waits opens its question, one that booked its operation (Q84); any other opens its rule. */
function open(entry: JournalEntry) {
  const link = journalLink(entry)
  if (link.kind === 'question') {
    confirming.value = entry
    return
  }
  if (link.kind === 'tx') return void openEntity({ kind: 'tx', id: link.id })
  openRule(entry)
}

/** The rule of a run: a card in place, a reminder or an alert in its list. */
function openRule(entry: JournalEntry) {
  if (entry.kind === 'reminder') return void router.push({ name: 'notifications', query: { view: 'reminders' } })
  if (entry.kind === 'alert') return void router.push({ name: 'notifications', query: { view: 'alerts' } })
  void router.push({ name: 'automations', query: { edit: entry.source_id, kind: entry.kind } })
}
/** The run's actions (Q123): right click and «⋯» on every row, «Записать» beside a skipped one. */
const runActions = useRunActions({ inJournal: true, openAutomation: openRule })
</script>

<template>
  <div class="grid gap-6">
    <div class="grid gap-4" data-tour="automations-journal">
      <div v-for="(column, side) in columns" :key="side" class="grid min-w-0 gap-4 sm:gap-6">
        <ToggleGroup
          v-if="side === 0"
          :model-value="show"
          type="single"
          variant="chip"
          :spacing="2"
          class="flex-wrap justify-start"
          data-tour="journal-confirm"
          :aria-label="t('automations.journal.show')"
          @update:model-value="(value) => value && (show = value as JournalShow)"
        >
          <ToggleGroupItem v-for="kind in JOURNAL_SHOWS" :key="kind" :value="kind" class="px-3">
            {{ t(`automations.journal.shows.${kind}`) }}
          </ToggleGroupItem>
        </ToggleGroup>
        <SectionState
          v-if="side === 0 && !days.length"
          :loading="journal.isPending.value"
          :error="journal.error.value"
          :empty="!days.length"
          :empty-title="t('workflow.journal.empty')"
          :empty-description="t('workflow.journal.emptyHint')"
          :rows="5"
          @retry="journal.refetch()"
        />
        <Card v-for="day in column" :key="day.key" flush class="overflow-hidden" data-journal-day>
          <h2 class="px-4 pt-4 pb-2 text-base font-medium">{{ dayTitle(day) }}</h2>
          <ul class="divide-y divide-border">
            <li v-for="entry in day.entries" :key="entry.id"><JournalRow :entry="entry" :run-actions="runActions" @open="open(entry)" /></li>
          </ul>
        </Card>
      </div>
    </div>
    <section v-if="queue.data.value?.length && show !== 'errors'" class="grid gap-3">
      <h2 class="heading-section">{{ t('workflow.journal.waiting') }}</h2>
      <WorkflowQueue />
    </section>
  </div>
  <AutomationConfirmDialog v-model:open="confirmOpen" :entry="confirmShown" :store-name="storeName" />
  <RunAmountSheet :run-actions="runActions" />
</template>
