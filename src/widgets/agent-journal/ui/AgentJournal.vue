<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RotateCcw, ScrollText } from 'lucide-vue-next'

import { areaLabel, commandLabel, useAgentJournal } from '@/entities/agent'
import { formatDateTime } from '@/shared/lib/format'
import { useIsPhone } from '@/shared/lib/phone'
import { Badge } from '@/shared/ui/badge'
import { Button } from '@/shared/ui/button'
import { ConfirmDialog } from '@/shared/ui/confirm-dialog'
import { SectionState } from '@/shared/ui/section-state'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'

import { changeCounts, JOURNAL_PAGE, KIND_TONE, lineKey, resultLabel } from '../lib/journal-line'
import { useJournalUndo } from '../model/use-journal-undo'

/**
 * The owner's journal of agents (spec vault-cli E11): changes, reads and refused calls, newest first; repeated calls of
 * one command within a minute fold into one line «×5». A table on a desktop, two-line items on a phone; 50 lines at a
 * time. An agent's applied change carries «Отменить» (a reserved last column on a desktop, so rows do not move); a
 * deletion or a change of more records asks first.
 */
const props = defineProps<{ agentId: string | null }>()
const { t, te } = useI18n()
const phone = useIsPhone()
const journal = useAgentJournal(() => props.agentId)
const shown = ref(JOURNAL_PAGE)
watch(
  () => props.agentId,
  () => (shown.value = JOURNAL_PAGE),
)
/** What each line shows, worked out once per line (not per cell in the template). */
const lines = computed(() =>
  journal.lines.value.slice(0, shown.value).map((line) => ({
    line,
    key: lineKey(line),
    time: formatDateTime(line.last_at),
    agent: line.agent_name ?? t('agents.journal.owner'),
    command: commandLabel(line.command, t, te),
    area: areaLabel(line.area, t, te),
    result: resultLabel(line, t, te),
    counts: changeCounts(line),
    kind: t(`agents.journal.kind.${line.kind}`),
  })),
)
const rest = computed(() => journal.lines.value.length - lines.value.length)
const all = computed(() => props.agentId === null)
const undo = useJournalUndo()
</script>

<template>
  <SectionState
    :loading="journal.query.isPending.value"
    :error="journal.query.error.value"
    :empty="journal.lines.value.length === 0"
    :empty-title="t('agents.journal.empty')"
    :empty-description="t('agents.journal.emptyHint')"
    :empty-icon="ScrollText"
    compact
    @retry="journal.query.refetch()"
  >
    <ul v-if="phone" class="grid" data-agent-journal>
      <li
        v-for="row in lines"
        :key="row.key"
        class="grid gap-0.5 border-b border-border py-2.5"
        data-agent-journal-line
        :data-kind="row.line.kind"
        :data-command="row.line.command"
      >
        <div class="flex items-baseline justify-between gap-3">
          <span class="min-w-0 truncate text-sm font-medium">{{ row.command }}</span>
          <Badge :variant="KIND_TONE[row.line.kind]" class="shrink-0">{{ row.kind }}</Badge>
        </div>
        <div class="flex flex-wrap gap-x-3 text-xs text-muted-foreground tabular-nums">
          <span>{{ row.time }}</span>
          <span v-if="all">{{ row.agent }}</span>
          <span>{{ row.area }}</span>
          <span>{{ row.result }}</span>
          <span v-if="row.counts">{{ row.counts }}</span>
          <span v-if="row.line.count > 1">×{{ row.line.count }}</span>
          <span v-if="row.line.undone">{{ t('agents.journal.undone') }}</span>
          <Button
            v-if="row.line.change_id"
            variant="link"
            size="sm"
            class="ml-auto h-auto p-0 text-xs"
            :loading="undo.pending.value === row.line.change_id"
            data-agent-journal-undo
            @click="undo.start(row.line)"
          >
            {{ t('agents.undo.action') }}
          </Button>
        </div>
      </li>
    </ul>
    <Table v-else data-agent-journal>
      <TableHeader>
        <TableRow>
          <TableHead>{{ t('agents.journal.time') }}</TableHead>
          <TableHead v-if="all">{{ t('agents.journal.agent') }}</TableHead>
          <TableHead>{{ t('agents.journal.command') }}</TableHead>
          <TableHead>{{ t('agents.journal.area') }}</TableHead>
          <TableHead>{{ t('agents.journal.result') }}</TableHead>
          <TableHead class="text-right">{{ t('agents.journal.count') }}</TableHead>
          <TableHead class="w-32"><span class="sr-only">{{ t('agents.undo.column') }}</span></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow v-for="row in lines" :key="row.key" data-agent-journal-line :data-kind="row.line.kind" :data-command="row.line.command">
          <TableCell class="whitespace-nowrap tabular-nums">{{ row.time }}</TableCell>
          <TableCell v-if="all" class="max-w-32 truncate">{{ row.agent }}</TableCell>
          <TableCell class="min-w-40 whitespace-normal">
            <div class="grid min-w-0 gap-1">
              <span>{{ row.command }}</span>
              <Badge :variant="KIND_TONE[row.line.kind]" class="w-fit">{{ row.kind }}</Badge>
            </div>
          </TableCell>
          <TableCell class="whitespace-nowrap">{{ row.area }}</TableCell>
          <TableCell class="whitespace-normal">
            {{ row.result }}<span v-if="row.line.undone" class="text-muted-foreground"> · {{ t('agents.journal.undone') }}</span>
          </TableCell>
          <TableCell class="text-right whitespace-nowrap tabular-nums">
            {{ row.counts }}<template v-if="row.line.count > 1">×{{ row.line.count }}</template>
          </TableCell>
          <TableCell class="w-32 text-right">
            <Button
              v-if="row.line.change_id"
              variant="ghost"
              size="sm"
              :loading="undo.pending.value === row.line.change_id"
              data-agent-journal-undo
              @click="undo.start(row.line)"
            >
              <RotateCcw />{{ t('agents.undo.action') }}
            </Button>
          </TableCell>
        </TableRow>
      </TableBody>
    </Table>
    <Button v-if="rest > 0" variant="outline" size="sm" class="mt-3 w-fit" data-agent-journal-more @click="shown += JOURNAL_PAGE">
      {{ t('agents.journal.more', { count: Math.min(rest, JOURNAL_PAGE) }) }}
    </Button>
    <ConfirmDialog
      v-model:open="undo.confirmOpen.value"
      :title="t('agents.undo.confirmTitle')"
      :description="t('agents.undo.confirmBody', { counts: undo.asking.value ? changeCounts(undo.asking.value) : '' })"
      :confirm-label="t('agents.undo.confirm')"
      :pending="undo.pending.value !== null"
      overlay="agent-undo"
      @confirm="undo.confirm"
    />
  </SectionState>
</template>
