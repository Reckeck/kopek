<script setup lang="ts">
import { computed, ref, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRouter } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'
import { Check, ChevronRight, Clock, Minus, TriangleAlert } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { BookSkippedButton, RunAmountSheet, useRunActions } from '@/features/automation-book-skipped'
import { AutomationConfirmDialog } from '@/features/workflow-manage'
import { call } from '@/shared/api/ipc'
import { useStoreTree } from '@/shared/api/queries'
import { useHeldWhileClosed } from '@/shared/lib/close-reset'
import { openEntity } from '@/shared/lib/entity-link'
import { formatDayMonth } from '@/shared/lib/format'
import { bookNote, journalDays, journalLink, journalOutcome } from '@/shared/lib/journal-run'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { useJournalNames } from '@/shared/lib/use-journal-names'
import { WORKFLOW_KEYS } from '@/shared/lib/workflow'
import { useIsPhone } from '@/shared/lib/phone'
import { ActionMenu } from '@/shared/ui/action-menu'
import { Button } from '@/shared/ui/button'
import { ContextMenu } from '@/shared/ui/context-menu'
import { ListRow } from '@/shared/ui/list-row'

import { newestRuns } from '../lib/newest-runs'

/**
 * An existing automation's editor (D6): «Следующее: 21 дек.», its last three runs, newest first (a back-dated one says
 * «записано <день> · задним числом», as the old card did, Q129), and «Весь журнал ›».
 * A row opens its run as the journal page does (owner, 30.11): a booked one its operation, a waiting one its question,
 * any other the journal itself.
 */
const props = defineProps<{ automationId: string }>()
const { t } = useI18n()
const card = useQuery({
  // no placeholder: another automation's runs must not show under this one
  queryKey: computed(() => WORKFLOW_KEYS.card(props.automationId)),
  queryFn: () => call<AutomationCard>('get_automation_card', { id: props.automationId }),
})
const shown = computed(() => (card.data.value?.id === props.automationId ? card.data.value : null))
const next = computed(() => (shown.value?.next_at ? formatDayMonth(shown.value.next_at) : ''))
const names = useJournalNames()
const TONE: Record<string, Component> = { done: Check, failed: TriangleAlert, waiting: Clock, asking: Clock }
const rows = computed(() =>
  newestRuns(shown.value?.runs ?? [], 3).map((run) => {
    const { key, params } = journalOutcome(run, names.value)
    const said = params ? t(key, params) : t(key)
    const note = bookNote(run)
    const days = journalDays(run)
    const recorded = days.recorded ? t('journalRun.recorded', { date: formatDayMonth(days.recorded) }) : ''
    const subtitle = [said, note ? t(note) : '', recorded].filter(Boolean).join(' · ')
    return { run, link: journalLink(run), title: formatDayMonth(days.about), subtitle }
  }),
)
const router = useRouter()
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
/** The run's actions (Q123), the same as the journal page's; inside the automation already. */
const runActions = useRunActions({ inAutomation: true })
const phone = useIsPhone()
function open(run: JournalEntry) {
  const link = journalLink(run)
  if (link.kind === 'question') confirming.value = run
  else if (link.kind === 'tx') openEntity({ kind: 'tx', id: link.id })
  else void router.push({ name: 'automations-journal' })
}
</script>

<template>
  <section class="grid grid-cols-[minmax(0,1fr)] gap-1" data-goal-runs data-tour="goal-runs">
    <p class="min-h-5 text-sm text-muted-foreground" data-goal-next>
      <template v-if="next">{{ t('automationGoals.next', { date: next }) }}</template>
    </p>
    <div class="flex min-h-10 items-center justify-between gap-3">
      <h3 class="text-base font-medium">{{ t('automations.tab.journal') }}</h3>
      <Button as-child variant="ghost" size="sm" class="text-muted-foreground">
        <RouterLink :to="{ name: 'automations-journal' }" data-goal-journal>{{ t('automationGoals.allRuns') }}<ChevronRight class="size-4" /></RouterLink>
      </Button>
    </div>
    <p v-if="shown && !rows.length" class="text-sm text-muted-foreground">{{ t('automationCard.noRuns') }}</p>
    <ul class="grid grid-cols-[minmax(0,1fr)]">
      <li v-for="row in rows" :key="row.run.id" class="flex items-center gap-2 border-b border-border last:border-b-0" data-goal-run>
        <!-- The shared row's hover (owner, 30.11): rounded, inset like the list rows, the text where the row's text is. -->
        <ContextMenu :actions="() => runActions.actions(row.run)">
        <Button
          variant="ghost"
          class="-mx-2 my-0.5 h-auto min-w-0 flex-1 justify-start gap-2 rounded-md px-2 py-0 text-left font-normal whitespace-normal"
          :aria-label="`${row.title} · ${row.subtitle}`"
          :data-goal-run-link="row.link.kind"
          @click="open(row.run)"
        >
          <ListRow :title="row.title" :subtitle="row.subtitle" :icon="TONE[row.run.status] ?? Minus" wrap-subtitle class="min-w-0 flex-1">
            <template v-if="row.run.money.amount && row.run.money.currency" #value>
              <Money :amount="row.run.money.amount" :currency="row.run.money.currency" :at="row.run.at" />
            </template>
          </ListRow>
          <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
        </Button>
        </ContextMenu>
        <BookSkippedButton :entry="row.run" :run-actions="runActions" />
        <ActionMenu v-if="phone" :actions="runActions.actions(row.run)" :label="t('runActions.menu')" :sheet="{ title: row.title }" data-goal-run-more />
      </li>
    </ul>
    <AutomationConfirmDialog v-model:open="confirmOpen" :entry="confirmShown" :store-name="storeName" />
    <RunAmountSheet :run-actions="runActions" />
  </section>
</template>
