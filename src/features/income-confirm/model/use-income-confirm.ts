import { computed, type MaybeRefOrGetter, toValue } from 'vue'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import { call } from '@/shared/api/ipc'
import { LEDGER_KEYS, PLANNING_KEYS } from '@/shared/lib/planning'

/** A Home to-do «Пришёл доход?» (BQ10): the automation, its expected payout and the run that waits. */
export interface IncomeAsk {
  automationId: string
  name: string
  amount: string
  currency: string
  runId: string
  waitId: string
}

/** The to-do as an ask, when it is one the core can answer in place. */
export function incomeAskOf(todo: TodayTodo): IncomeAsk | null {
  if (todo.kind !== 'distribution' || !todo.ask || !todo.amount) return null
  return {
    automationId: todo.source_id,
    name: todo.title,
    amount: todo.amount,
    currency: todo.ask.currency,
    runId: todo.ask.run_id,
    waitId: todo.ask.wait_id,
  }
}

/** «Как обычно»: the rows the rule makes of `amount` (the expected payout by default); writes nothing. */
export function useUsualRows(ask: MaybeRefOrGetter<IncomeAsk | null>, amount?: MaybeRefOrGetter<string>) {
  return useQuery({
    queryKey: computed(() => ['distribution-rule-preview', toValue(ask)?.automationId, toValue(amount) ?? null]),
    queryFn: () =>
      call<DistributionPreview>('preview_distribution_rule', {
        automationId: toValue(ask)?.automationId,
        amount: toValue(amount) || null,
      }),
    enabled: computed(() => Boolean(toValue(ask))),
    placeholderData: keepPreviousData,
    retry: false,
  })
}

function useRefresh() {
  const queryClient = useQueryClient()
  return () => {
    for (const queryKey of [...PLANNING_KEYS, ...LEDGER_KEYS]) void queryClient.invalidateQueries({ queryKey })
  }
}

/**
 * «Да, разложить как обычно» and «Записать N и разложить» (`confirm_distribution`): the income is booked at `amount`
 * and distributed by the rule, `mode` choosing where a different amount's difference comes from.
 */
export function useConfirmIncome() {
  const { t } = useI18n()
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (input: { ask: IncomeAsk; amount: string; mode?: OnOtherAmount }) =>
      call<Transaction>('confirm_distribution', {
        input: { run_id: input.ask.runId, amount: input.amount, ...(input.mode ? { mode: input.mode } : {}) },
      }),
    onSettled: refresh,
    meta: {
      success: (_data, variables) => t('incomeConfirm.done', { name: (variables as { ask: IncomeAsk }).ask.name }),
      error: 'incomeConfirm.failed',
    },
  })
}

/** «Нет»: the money did not come, the run books nothing (`answer_workflow_wait`, `yes: false`). */
export function useDeclineIncome() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: (ask: IncomeAsk) => call<RunReport>('answer_workflow_wait', { input: { id: ask.waitId, yes: false } }),
    onSettled: refresh,
    meta: { success: 'incomeConfirm.declined', error: 'incomeConfirm.failed' },
  })
}
