import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { BookOpen, CalendarCheck, CalendarX, ReceiptText, SkipForward, Workflow } from 'lucide-vue-next'

import { call } from '@/shared/api/ipc'
import { openEntity } from '@/shared/lib/entity-link'
import { LEDGER_KEYS, PLANNING_KEYS } from '@/shared/lib/planning'
import { WORKFLOW_KEYS } from '@/shared/lib/workflow'
import type { UiAction } from '@/shared/ui/context-menu'

import { canBook } from '../lib/book-skipped'
import { useBookSkipped, useVaries } from './use-book-skipped'

/** Where the menu is shown: a place inside the journal or the automation leaves out the item that leads there. */
export interface RunActionsHost {
  inJournal?: boolean
  inAutomation?: boolean
  /** «Открыть автоматизацию»: the host knows how (a card in place, the editor). */
  openAutomation?: (entry: JournalEntry) => void
}

function useRefresh() {
  const queryClient = useQueryClient()
  return () => {
    for (const queryKey of [
      WORKFLOW_KEYS.list,
      WORKFLOW_KEYS.runs,
      WORKFLOW_KEYS.waits,
      ...LEDGER_KEYS,
      ...PLANNING_KEYS,
    ])
      void queryClient.invalidateQueries({ queryKey })
  }
}

/**
 * The actions of a journal run (Q123, owner 30.11: «Элементы журнала не имеют действий правой кнопкой мыши»), one
 * definition for the journal page and the editor's journal: right click and the phone «⋯» show the same items.
 * Done with an operation → «Открыть операцию», «Отменить запись»; skipped → «Записать», «Открыть в журнале»; waiting
 * for «да» → «Записать», «Пропустить»; «Открыть автоматизацию» outside it. «Записать» of a repeat whose amount differs
 * asks the amount first (`sheet`).
 */
export function useRunActions(host: RunActionsHost = {}) {
  const { t } = useI18n()
  const router = useRouter()
  const refresh = useRefresh()
  const book = useBookSkipped()
  const varies = useVaries()
  /** The run whose amount the sheet asks. */
  const sheet = ref<JournalEntry | null>(null)

  const answer = useMutation({
    mutationFn: (input: AnswerWorkflowWaitInput) => call<RunReport>('answer_workflow_wait', { input }),
    onSuccess: refresh,
    meta: {
      success: (_data, variables) =>
        (variables as AnswerWorkflowWaitInput).yes ? 'runActions.recorded' : 'runActions.skippedOnce',
      error: 'runActions.answerFailed',
    },
  })
  const unbook = useMutation({
    mutationFn: (ids: string[]) => call<DeletedTransaction[]>('delete_transactions', { ids }),
    onSuccess: refresh,
    meta: {
      success: 'runActions.unbooked',
      error: 'runActions.unbookFailed',
      undo: (data) => call('restore_transactions', { items: data as DeletedTransaction[] }).then(refresh),
    },
  })

  /** «Записать»: a question gets «да», a skipped run is booked on its day; a differing amount is asked first. */
  function record(entry: JournalEntry, amount?: string, done?: () => void) {
    if (amount === undefined && varies(entry)) {
      sheet.value = entry
      return
    }
    const onSuccess = () => done?.()
    if (entry.wait_id) return answer.mutate({ id: entry.wait_id, yes: true, amount }, { onSuccess })
    book.mutate({ run_id: entry.id, amount, day: entry.as_of ?? entry.at }, { onSuccess })
  }

  function actions(entry: JournalEntry): UiAction[] {
    const asks = Boolean(entry.wait_id)
    const booked = entry.status === 'done' && entry.tx_ids.length > 0
    const skipped = !asks && entry.status !== 'done' && entry.status !== 'shown'
    const run = entry.kind === 'repeat' || entry.kind === 'scheme'
    return [
      {
        id: 'record',
        label: t('bookSkipped.action'),
        icon: CalendarCheck,
        hidden: !asks && !canBook(entry),
        run: () => record(entry),
      },
      {
        id: 'skip',
        label: t('runActions.skip'),
        icon: SkipForward,
        hidden: !asks,
        run: () => answer.mutate({ id: entry.wait_id ?? '', yes: false }),
      },
      {
        id: 'open-tx',
        label: t('runActions.openTx'),
        icon: ReceiptText,
        hidden: !booked,
        run: () => openEntity({ kind: 'tx', id: entry.tx_ids[0] }),
      },
      {
        id: 'open-journal',
        label: t('runActions.openJournal'),
        icon: BookOpen,
        hidden: !skipped || !run || host.inJournal,
        run: () => void router.push({ name: 'automations-journal' }),
      },
      {
        id: 'open-automation',
        label: t('runActions.openAutomation'),
        icon: Workflow,
        hidden: host.inAutomation || !host.openAutomation,
        run: () => host.openAutomation?.(entry),
      },
      {
        id: 'unbook',
        label: t('runActions.unbook'),
        icon: CalendarX,
        destructive: true,
        hidden: !booked || !run,
        run: () => unbook.mutate(entry.tx_ids),
      },
    ]
  }

  return { actions, record, sheet, pending: () => book.isPending.value || answer.isPending.value }
}

export type RunActions = ReturnType<typeof useRunActions>
