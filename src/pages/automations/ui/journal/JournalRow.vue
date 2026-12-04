<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { AlertTriangle, Check, ChevronRight, Clock, Minus } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { BookSkippedButton, type RunActions, canBook } from '@/features/automation-book-skipped'
import { formatDayMonth } from '@/shared/lib/format'
import { bookNote, journalLink, journalOutcome } from '@/shared/lib/journal-run'
import { useJournalNames } from '@/shared/lib/use-journal-names'
import { Button } from '@/shared/ui/button'
import { useIsPhone } from '@/shared/lib/phone'
import { ActionMenu } from '@/shared/ui/action-menu'
import { ContextMenu } from '@/shared/ui/context-menu'
import { IconBadge } from '@/shared/ui/icon-badge'

import { runMark, runTime } from '../../model/journal-days'

/**
 * A run in the journal (board 1032412): its mark, the rule, the time and what came of it, the sum,
 * «починить» when it broke. The row leads on (Q84): a run that booked opens its operation, one that waits its
 * question, any other its rule. Right click, and «⋯» on a phone, give the run's actions (Q123: `useRunActions`).
 */
const props = defineProps<{ entry: JournalEntry; runActions: RunActions }>()
const emit = defineEmits<{ open: [] }>()
const phone = useIsPhone()
const { t } = useI18n()
const names = useJournalNames()

const MARK_ICON = { wait: Clock, done: Check, skip: Minus, error: AlertTriangle } as const
const mark = computed(() => runMark(props.entry))
const link = computed(() => journalLink(props.entry))
const outcome = computed(() => {
  const said = props.entry.wait_id ? t('automations.journal.asksYou') : sayOutcome()
  // A run made «задним числом» is about the day it booked as of; when it was recorded comes last (Q84).
  if (!props.entry.as_of) return `${runTime(props.entry.at)} · ${said}`
  const day = t('journalRun.forDay', { date: formatDayMonth(props.entry.as_of) })
  return `${day} · ${said} · ${t('journalRun.recorded', { date: runTime(props.entry.at) })}`
})
function sayOutcome() {
  const { key, params } = journalOutcome(props.entry, names.value)
  const said = params ? t(key, params) : t(key)
  // A skipped day booked some other way says why it has no «Записать» (Q123).
  const note = bookNote(props.entry)
  return note ? `${said} · ${t(note)}` : said
}
const actions = () => props.runActions.actions(props.entry)
const label = computed(() =>
  props.entry.wait_id ? t('automations.journal.confirmName', { name: props.entry.name }) : props.entry.name,
)
</script>

<template>
  <!-- «Записать» on a skipped run sits beside the row, not inside it (Q123): one button never holds another. -->
  <ContextMenu :actions="actions">
    <div
      class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 md:flex"
      :class="(canBook(props.entry) || phone) && 'pr-4'"
      data-journal-entry
    >
      <Button
        variant="ghost"
        class="h-auto min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)_auto] items-start justify-start gap-x-3 gap-y-0.5 rounded-none px-4 py-2.5 text-left
          font-normal whitespace-normal focus-visible:ring-inset focus-visible:ring-offset-0 max-md:grid md:items-center md:gap-3"
        :aria-label="label"
        :data-journal-row="props.entry.status"
        :data-journal-confirm="props.entry.wait_id || undefined"
        :data-journal-link="link.kind"
        @click="emit('open')"
      >
        <IconBadge :icon="MARK_ICON[mark]" />
        <span class="contents md:grid md:min-w-0 md:flex-1">
          <span class="self-center text-base font-medium max-md:min-w-0 max-md:col-start-2 max-md:row-start-1">{{ props.entry.name }}</span>
          <span class="text-sm text-muted-foreground max-md:col-span-3 max-md:col-start-1 max-md:row-start-2">{{ outcome }}</span>
        </span>
        <span
          v-if="mark === 'error'"
          class="shrink-0 self-center text-sm font-semibold text-destructive max-md:col-start-3 max-md:row-start-1"
        >{{ t('automations.journal.fix') }}</span>
        <span
          v-else-if="props.entry.money.amount && props.entry.money.currency"
          class="shrink-0 self-center text-base font-semibold tabular-nums max-md:col-start-3 max-md:row-start-1"
        >
          <Money :amount="props.entry.money.amount" :currency="props.entry.money.currency" :decimals="0" />
        </span>
        <ChevronRight class="size-4 shrink-0 text-muted-foreground max-md:hidden" />
      </Button>
      <BookSkippedButton
        class="max-md:col-span-2 max-md:row-start-2 max-md:mb-2 max-md:ml-[4.25rem] max-md:justify-self-start"
        :entry="props.entry"
        :run-actions="props.runActions"
      />
      <ActionMenu
        v-if="phone"
        class="max-md:col-start-2 max-md:row-start-1"
        :actions="actions()"
        :label="t('runActions.menu')"
        :sheet="{ title: props.entry.name }"
        data-journal-more
      />
    </div>
  </ContextMenu>
</template>
