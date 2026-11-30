import { computed, type Ref } from 'vue'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { LEDGER_KEYS, PLANNING_KEYS } from '@/shared/lib/planning'
import { txId } from '@/shared/lib/transactions'
import { txDetailsTx } from '@/shared/lib/tx-details'

import { type SplitRow, cutRows, distributionRows, rowProblem, storeOf } from '../lib/split-rows'

const KEYS = [...LEDGER_KEYS, ...PLANNING_KEYS, ['envelopes'], ['goals']]

/** An open card of the income shows the version just written. */
function shown(income: Transaction) {
  if (txDetailsTx.value && txId(txDetailsTx.value) === txId(income)) txDetailsTx.value = income
  return income
}

/** The stored parts as the rows that book them again (the remainder included). */
const storedRows = (parts: readonly DistributionPart[]): DistributionRow[] =>
  parts.map((part) => ({ kind: part.kind, target: part.target }))

function useRefresh() {
  const queryClient = useQueryClient()
  return () => {
    for (const queryKey of KEYS) void queryClient.invalidateQueries({ queryKey })
  }
}

interface SaveVars {
  rows: SplitRow[]
  preview: DistributionPreview | undefined
  /** The stored parts while editing: «Изменить раскладку» writes over them and «Отменить» brings them back. */
  before: DistributionPart[] | null
}

/**
 * The distribution of a saved income (spec redesign-b B8-B11): the rows resolved as a save would book them
 * (`preview_distribution`; `over` when they ask for more than the income, `cut` by `keep_on_card_min`) and the write —
 * `distribute_income` for a new one, `update_distribution` over a stored one. «Отменить» in the toast undoes it:
 * `undo_distribution`, or the stored parts written back.
 */
export function useIncomeDistribute(
  income: Ref<Transaction>,
  rows: Ref<SplitRow[]>,
  keepMin: Ref<string>,
  open: Ref<boolean>,
) {
  const refresh = useRefresh()
  const source = computed((): IncomeSource => ({ source: 'stored', id: txId(income.value) }))
  const incomeStore = computed(() => ('topup' in income.value ? income.value.topup.store_id : ''))
  const ready = computed(
    () =>
      rows.value.length > 0 && rows.value.every((row) => !rowProblem(row, incomeStore.value) && storeOf(row) !== ''),
  )
  const preview = useQuery({
    queryKey: computed(() => ['distribution-preview', txId(income.value), rows.value, keepMin.value]),
    queryFn: () =>
      call<DistributionPreview>('preview_distribution', {
        input: {
          income: source.value,
          rows: distributionRows(rows.value),
          ...(Number(keepMin.value) > 0 ? { keep_on_card_min: keepMin.value } : {}),
        },
      }),
    enabled: computed(() => open.value && ready.value),
    placeholderData: keepPreviousData,
    retry: false,
  })
  const save = useMutation({
    mutationFn: ({ rows: sent, preview: seen, before }: SaveVars) => {
      const booked = distributionRows(cutRows(sent, seen))
      if (before)
        return call<IncomeTree>('update_distribution', { input: { income_id: txId(income.value), rows: booked } }).then(
          (tree) => tree.income,
        )
      return call<DistributedIncome>('distribute_income', { input: { income: source.value, rows: booked } }).then(
        (done) => done.income,
      )
    },
    onSuccess: (saved) => {
      refresh()
      shown(saved)
    },
    meta: {
      success: 'incomeSplit.saved',
      error: 'incomeSplit.saveFailed',
      undo: (data, variables) => {
        const saved = data as Transaction
        const { before } = variables as SaveVars
        const back = before
          ? call<IncomeTree>('update_distribution', {
              input: { income_id: txId(saved), rows: storedRows(before) },
            }).then((tree) => tree.income)
          : call<Transaction>('undo_distribution', { incomeId: txId(saved) })
        return back.then((restored) => {
          refresh()
          return shown(restored)
        })
      },
    },
  })
  return { preview, save }
}

/** «Отменить раскладку»: every transfer and move of the distribution goes; «Отменить» in the toast books them again. */
export function useUndoDistribution() {
  const refresh = useRefresh()
  return useMutation({
    mutationFn: ({ income }: { income: Transaction; parts: DistributionPart[] }) =>
      call<Transaction>('undo_distribution', { incomeId: txId(income) }),
    onSuccess: (income) => {
      refresh()
      shown(income)
    },
    meta: {
      success: 'incomeSplit.undone',
      error: 'incomeSplit.undoFailed',
      undo: (data, variables) => {
        const { parts } = variables as { parts: DistributionPart[] }
        const input = { income: { source: 'stored', id: txId(data as Transaction) }, rows: storedRows(parts) }
        return call<DistributedIncome>('distribute_income', { input }).then((done) => {
          refresh()
          return shown(done.income)
        })
      },
    },
  })
}
