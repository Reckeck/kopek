import { type IncomePartRow, emptyPart, partsInput, partsProblem } from '@/features/income-parts'
import { type SplitRow, distributionRows, emptyRow, rowProblem } from '@/features/income-distribute'
import type { QuickSaveInput } from '@/features/transaction-create'

/**
 * «Разложить по счетам» of a new income in quick add (spec B9): «Пришло частями» (`parts`) or «Раскладываю сам»
 * (`distribution`), never both; `null` = one account, nothing split.
 */
export type SplitMode = 'parts' | 'distribute'

export interface QuickSplit {
  mode: SplitMode | null
  parts: IncomePartRow[]
  rows: SplitRow[]
}

export const emptySplit = (): QuickSplit => ({ mode: null, parts: [], rows: [] })

/** The rows a mode starts with: the income's account with the whole sum and one empty part; one empty distribution row. */
export function startMode(mode: SplitMode, storeId: string, amount: string): QuickSplit {
  if (mode === 'parts') return { mode, parts: [{ storeId, amount }, emptyPart()], rows: [] }
  return { mode, parts: [], rows: [emptyRow()] }
}

/** Something typed in the mode's rows: switching away asks first (B9). */
export function splitTyped(split: QuickSplit): boolean {
  if (split.mode === 'parts') return split.parts.slice(1).some((part) => part.storeId || part.amount)
  return split.rows.some((row) => row.value !== '' || ('store' in row.target && row.target.store.id !== ''))
}

/** What keeps the split from saving, or `null`. */
export function splitProblem(split: QuickSplit, total: string, incomeStore: string): string | null {
  if (split.mode === 'parts') return partsProblem(total, split.parts)
  if (split.mode === 'distribute') return split.rows.map((row) => rowProblem(row, incomeStore)).find(Boolean) ?? null
  return null
}

/** The save with the split: a topup with `parts`, or the income and its rows in one `distribute_income`. */
export function splitSave(split: QuickSplit, input: TransactionInput): QuickSaveInput | null {
  if (input.type !== 'topup' || !split.mode) return null
  if (split.mode === 'parts') {
    const parts = partsInput(split.parts)
    return { ...input, store_id: parts[0]?.store_id ?? input.store_id, parts }
  }
  return { distribute: { input, rows: distributionRows(split.rows) } }
}
