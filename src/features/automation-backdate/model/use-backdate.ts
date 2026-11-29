import { type MaybeRefOrGetter, computed, toValue } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { notify } from '@/shared/lib/notify'
import { LEDGER_KEYS, PLANNING_KEYS } from '@/shared/lib/planning'
import { WORKFLOW_KEYS } from '@/shared/lib/workflow'

import { refusalText, runIdsOf } from '../lib/backdate'

/** Under `workflows`: a run, a switch or a catch-up refreshes the count. */
export const missedKey = (id: string | null, from: string | null) => [...WORKFLOW_KEYS.list, 'missed', id, from]

/** The missed occurrences of a repeat after `from` (RFC3339); off while `id` or `from` is empty. */
export function useMissed(id: MaybeRefOrGetter<string | null>, from: MaybeRefOrGetter<string | null>) {
  return useQuery({
    queryKey: computed(() => missedKey(toValue(id), toValue(from))),
    queryFn: () =>
      call<MissedOccurrence[]>('missed_workflow_occurrences', {
        input: { id: toValue(id), from: toValue(from) },
      }),
    enabled: computed(() => Boolean(toValue(id) && toValue(from))),
    placeholderData: keepPreviousData,
    retry: false,
  })
}

/** The local days after `from` the repeat already ran, asked or was answered for (Q109): «уже записано». */
export function useTakenDays(id: MaybeRefOrGetter<string | null>, from: MaybeRefOrGetter<string | null>) {
  return useQuery({
    queryKey: computed(() => [...WORKFLOW_KEYS.list, 'taken', toValue(id), toValue(from)]),
    queryFn: () => call<string[]>('taken_workflow_days', { input: { id: toValue(id), from: toValue(from) } }),
    enabled: computed(() => Boolean(toValue(id) && toValue(from))),
    placeholderData: keepPreviousData,
    retry: false,
  })
}

/** The rule's card, for its schedule (Q86); the same key as the card's own, so an open card serves it. */
export function useRuleCard(id: MaybeRefOrGetter<string | null>) {
  return useQuery({
    queryKey: computed(() => WORKFLOW_KEYS.card(toValue(id))),
    queryFn: () => call<AutomationCard>('get_automation_card', { id: toValue(id) }),
    enabled: computed(() => Boolean(toValue(id))),
    // no placeholder: another rule's schedule must not show under this one's name
  })
}

/** Undo of a back-dated run or a catch-up: its questions go, the days count as missed again. */
const undoRuns = (reports: unknown) => call<null>('undo_backdated_runs', { runIds: runIdsOf(reports as RunReport[]) })

/**
 * «Задним числом…» (one action since Q88): a question «Записать?» per day is created (nothing is booked
 * until it is answered), the toast says how many and offers «Отменить». A refusal the dialog words itself (a date in the future, before the account) is shown under
 * its field; any other error goes to a toast.
 */
export function useBackdateActions() {
  const { t } = useI18n()
  const router = useRouter()
  const queryClient = useQueryClient()
  /** The questions wait in «Нужно сделать» on Home (Q114): the toast leads there. */
  const toTodo = () => ({ label: t('backdate.openTodo'), onClick: () => void router.push({ name: 'dashboard' }) })
  function refresh() {
    for (const queryKey of [
      WORKFLOW_KEYS.list,
      WORKFLOW_KEYS.runs,
      WORKFLOW_KEYS.waits,
      ...LEDGER_KEYS,
      ...PLANNING_KEYS,
    ])
      void queryClient.invalidateQueries({ queryKey })
  }
  const failed = (error: unknown) => {
    if (!refusalText(error, t)) notify.error(error, 'backdate.failed')
  }

  const runOnce = useMutation({
    mutationFn: (input: RunWorkflowAsOfInput) =>
      call<RunReport>('run_workflow_as_of', { input }).then((report) => [report]),
    onSuccess: refresh,
    onError: failed,
    meta: {
      silent: 'a refusal is shown under the date field; onError toasts any other error',
      success: () => ({ text: t('backdate.done'), description: t('backdate.answerIn') }),
      undo: undoRuns,
      action: toTodo,
    },
  })

  const catchUp = useMutation({
    mutationFn: (input: CatchUpWorkflowInput) => call<RunReport[]>('catch_up_workflow', { input }),
    onSuccess: refresh,
    onError: failed,
    meta: {
      silent: 'a refusal is shown under the list; onError toasts any other error',
      success: (data) => ({
        text: t('backdate.caughtUp', { count: (data as RunReport[]).length }),
        description: t('backdate.answerIn'),
      }),
      undo: undoRuns,
      action: toTodo,
    },
  })

  return { runOnce, catchUp }
}
