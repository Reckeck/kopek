import { txMeta } from '@/shared/lib/transactions'

import { txIsImported } from './tx-imported'

/** How the core tags the interest it books on a deposit (`kopek_money::interest`): `interest:<store id>`. */
const INTEREST_PREFIX = 'interest:'

/**
 * Who made an operation when it was not the user (Q111): an automation or a scheme, the deposit's interest the app
 * accrued, an exchange import. `planned` is the moment it was booked for; `backdated` a run started «задним числом».
 */
export type TxOriginMark =
  | { kind: 'automation'; automationId: string; runId: string | null; planned: string | null; backdated: boolean }
  | { kind: 'interest'; storeId: string; period: string | null }
  | { kind: 'import' }

/** The run that booked it, as its journal row tells (`as_of` = a back-dated run). */
export type TxOriginRun = { tx_ids: string[]; as_of?: string }

/** The mark of an operation the app made; `null` for one entered by hand (an opening balance too: the user typed it). */
export function txOriginMark(tx: Transaction, runs: readonly TxOriginRun[] = []): TxOriginMark | null {
  const meta = txMeta(tx)
  const origin = meta.origin
  if (typeof origin !== 'object') return null
  if ('import' in origin) return txIsImported(tx) ? { kind: 'import' } : null
  const run = runs.find((entry) => entry.tx_ids.includes(meta.id))
  const backdated = Boolean(run?.as_of)
  if ('automation' in origin) {
    const { automation_id: id, planned_at: planned } = origin.automation
    if (id.startsWith(INTEREST_PREFIX))
      return { kind: 'interest', storeId: id.slice(INTEREST_PREFIX.length), period: planned || null }
    return { kind: 'automation', automationId: id, runId: null, planned: run?.as_of ?? (planned || null), backdated }
  }
  const { workflow_id: id, run_id: runId, planned_at: planned, planned_date: day } = origin.workflow
  return { kind: 'automation', automationId: id, runId, planned: run?.as_of ?? day ?? planned ?? null, backdated }
}
