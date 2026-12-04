import type { LocationQuery } from 'vue-router'

import { newLimitRequest, withoutNewLimit } from '@/widgets/budget-sheets'

export type BudgetSheetKind = 'limits' | 'plan' | 'goals'

export interface SheetRequest {
  kind: BudgetSheetKind
  focus: string
}

const SHEET_KEY = 'sheet'
const KINDS: readonly string[] = ['limits', 'plan', 'goals']

const first = (value: LocationQuery[string]): string => {
  const single = Array.isArray(value) ? value[0] : value
  return typeof single === 'string' ? single : ''
}

/** `?sheet=limits|plan|goals` opens that sheet; `?new=limit&category=<key>` opens the limits on the category. */
export function sheetRequest(query: LocationQuery): SheetRequest | null {
  const limit = newLimitRequest(query)
  if (limit) return { kind: 'limits', focus: limit.category }
  const kind = first(query[SHEET_KEY])
  return KINDS.includes(kind) ? { kind: kind as BudgetSheetKind, focus: '' } : null
}

/** The query without the request, so a reload or back does not open the sheet again. */
export function withoutSheetRequest(query: LocationQuery): LocationQuery {
  const { [SHEET_KEY]: _sheet, ...rest } = withoutNewLimit(query)
  return rest
}
