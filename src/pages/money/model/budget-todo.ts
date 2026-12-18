import type { useBudgetActions, useDismissBudgetAction } from '@/entities/report'
import type { RegularPreset } from '@/shared/lib/regular-preset'
import type { ComputedRef } from 'vue'

/**
 * What the to-do list («Сделать», budget v2 R1) needs from the screen it stands on: the month's items, the «×»,
 * the budget currency, an item's name, and where each button lands.
 */
export interface BudgetTodoHost {
  actions: ReturnType<typeof useBudgetActions>
  dismiss: ReturnType<typeof useDismissBudgetAction>
  currency: ComputedRef<string>
  nameOf: (action: BudgetAction) => string
  /** The limits sheet on the category. */
  limits: (category: string) => void
  /** The category's operations of the month. */
  operations: (category: string) => void
  /** Why the category is forecast over: its detail. */
  explain: (category: string) => void
  /** The savings sheet (a goal already topped up by an automation). */
  goals: () => void
  /** A new regular payment from a found repeating one. */
  regular: (preset: RegularPreset) => void
}
