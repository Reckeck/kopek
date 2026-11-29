import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { useI18n } from 'vue-i18n'

import { call } from '@/shared/api/ipc'
import { pluralForm } from '@/shared/lib/format'
import { LEDGER_KEYS } from '@/shared/lib/planning'
import { txId, txMeta } from '@/shared/lib/transactions'
import { openTxChain } from '@/shared/lib/tx-details'

/** Operations going into a chain: an existing one, or `null` for a new one («Новая цепочка с …»). */
export interface ChainJoin {
  txs: Transaction[]
  flowId: string | null
  /** Open the chain card once they are in. */
  reveal?: boolean
}

/** A change as it is sent: each operation's chain read before anything is written. */
type Sent<Change> = Change & { prior: Prior }

/** Each operation's chain before the change: what «Отменить» puts back. */
type Prior = Array<[id: string, flowId: string | null]>

const priorOf = (txs: Transaction[]): Prior => txs.map((tx) => [txId(tx), txMeta(tx).flow_id ?? null])

/** Back to where each one was: into its old chain, or out of any. */
async function restore(prior: Prior) {
  const byFlow = new Map<string | null, string[]>()
  for (const [id, flowId] of prior) byFlow.set(flowId, [...(byFlow.get(flowId) ?? []), id])
  for (const [flowId, ids] of byFlow) {
    if (flowId) await call('link_transactions', { input: { ids, flow_id: flowId } })
    else for (const id of ids) await call('unlink_transaction', { id })
  }
}

/** `added`: none was in a chain; `moved`: one came from another chain; `created`: a new chain. */
function joinKind(join: Sent<ChainJoin>): 'added' | 'moved' | 'created' {
  if (join.flowId === null) return 'created'
  return join.prior.some(([, flowId]) => flowId !== null && flowId !== join.flowId) ? 'moved' : 'added'
}

/**
 * Putting operations into a chain and taking them out of one (Q79): `link_transactions` with the chain's id moves an
 * operation from any chain it was in; «Отменить» puts every one back where it was.
 */
export function useChainChange(onDone: () => void = () => {}) {
  const { t, locale } = useI18n()
  const queryClient = useQueryClient()
  const refresh = () => {
    for (const queryKey of [...LEDGER_KEYS, ['entity-card']]) void queryClient.invalidateQueries({ queryKey })
  }
  const counted = (key: string, count: number) => t(`${key}.${pluralForm(count, locale.value)}`, { count })

  const join = useMutation({
    mutationFn: (change: Sent<ChainJoin>) =>
      call<string>('link_transactions', {
        input: { ids: change.txs.map(txId), flow_id: change.flowId ?? crypto.randomUUID() },
      }),
    onSuccess: (flowId, change) => {
      refresh()
      onDone()
      const last = change.txs.at(-1)
      if (change.reveal && last) openTxChain(last, flowId)
    },
    meta: {
      error: 'chainAttach.failed',
      success: (_flowId, change) => {
        const joined = change as Sent<ChainJoin>
        return counted(`chainAttach.${joinKind(joined)}`, joined.txs.length)
      },
      undo: (_flowId, change) => restore((change as Sent<ChainJoin>).prior),
    },
  })

  const leave = useMutation({
    mutationFn: async (change: Sent<{ txs: Transaction[] }>) => {
      for (const tx of change.txs) await call('unlink_transaction', { id: txId(tx) })
    },
    onSuccess: () => {
      refresh()
      onDone()
    },
    meta: {
      error: 'chainAttach.failed',
      success: (_data, change) => counted('chainAttach.removed', (change as Sent<{ txs: Transaction[] }>).txs.length),
      undo: (_data, change) => restore((change as Sent<{ txs: Transaction[] }>).prior),
    },
  })

  return {
    join,
    leave,
    /** Into a chain; the chain each one was in is read now, before the write changes it. */
    joinChain: (change: ChainJoin, options?: { onSuccess?: () => void }) =>
      join.mutate({ ...change, prior: priorOf(change.txs) }, options),
    leaveChain: (txs: Transaction[]) => leave.mutate({ txs, prior: priorOf(txs) }),
  }
}
