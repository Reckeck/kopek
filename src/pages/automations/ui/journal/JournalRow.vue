<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { AlertTriangle, Check, ChevronRight, Clock, MessageCircleQuestion, Minus, ReceiptText, Workflow } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { formatDayMonth } from '@/shared/lib/format'
import { journalLink, journalOutcome } from '@/shared/lib/journal-run'
import { Button } from '@/shared/ui/button'
import { ContextMenu, type UiAction } from '@/shared/ui/context-menu'
import { IconBadge } from '@/shared/ui/icon-badge'

import { runMark, runTime } from '../../model/journal-days'

/**
 * A run in the journal (board 1032412): its mark, the rule, the time and what came of it, the sum,
 * «починить» when it broke. The row leads on (Q84): a run that booked opens its operation, one that waits its
 * question, any other its rule; right click gives the same and «Открыть правило».
 */
const props = defineProps<{ entry: JournalEntry }>()
const emit = defineEmits<{ open: []; rule: [] }>()
const { t } = useI18n()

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
  const { key, params } = journalOutcome(props.entry)
  return params ? t(key, params) : t(key)
}
const OPEN_LABEL = { question: 'journalRun.openQuestion', tx: 'journalRun.openTx', rule: 'journalRun.openRule' } as const
const OPEN_ICON = { question: MessageCircleQuestion, tx: ReceiptText, rule: Workflow } as const
const actions = (): UiAction[] => [
  { id: 'open', label: t(OPEN_LABEL[link.value.kind]), icon: OPEN_ICON[link.value.kind], run: () => emit('open') },
  { id: 'rule', label: t('journalRun.openRule'), icon: Workflow, hidden: link.value.kind === 'rule', run: () => emit('rule') },
]
const label = computed(() =>
  props.entry.wait_id ? t('automations.journal.confirmName', { name: props.entry.name }) : props.entry.name,
)
</script>

<template>
  <ContextMenu :actions="actions">
    <Button
      variant="ghost"
      class="h-auto w-full justify-start gap-3 rounded-none px-4 py-2.5 text-left font-normal whitespace-normal focus-visible:ring-inset
        focus-visible:ring-offset-0"
      :aria-label="label"
      :data-journal-row="props.entry.status"
      :data-journal-confirm="props.entry.wait_id || undefined"
      :data-journal-link="link.kind"
      @click="emit('open')"
    >
      <IconBadge :icon="MARK_ICON[mark]" />
      <span class="grid min-w-0 flex-1">
        <span class="text-base font-medium">{{ props.entry.name }}</span>
        <span class="text-sm text-muted-foreground">{{ outcome }}</span>
      </span>
      <span v-if="mark === 'error'" class="shrink-0 text-sm font-semibold text-destructive">{{ t('automations.journal.fix') }}</span>
      <span v-else-if="props.entry.money.amount && props.entry.money.currency" class="shrink-0 text-base font-semibold tabular-nums">
        <Money :amount="props.entry.money.amount" :currency="props.entry.money.currency" :decimals="0" />
      </span>
      <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
    </Button>
  </ContextMenu>
</template>
