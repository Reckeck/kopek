import { decimalCmp, decimalSub } from '@/shared/lib/decimal'

export interface Overrun {
  /** The budget it breaks. */
  id: string
  /** How far over the limit the expense takes the period, in the budget's currency. */
  over: string
  currency: string
  /** The category whose limit it is; `null` for the total or a wallets' budget (board 466320 names the category). */
  category: string | null
}

/** The categories whose limits an expense counts against: its own and the parent of each (a parent's limit covers its children). */
export function withParents(
  keys: readonly string[],
  categories: readonly Pick<Category, 'key' | 'parent'>[] | undefined,
): string[] {
  const parents = keys
    .map((key) => categories?.find((category) => category.key === key)?.parent)
    .filter((key): key is string => Boolean(key))
  return [...new Set([...keys, ...parents])]
}

/** The active budgets the expense counts against: the total, a limit of any of `categories` (see `withParents`), or the wallet's store budget. */
export function matchingBudgets(
  statuses: BudgetStatus[],
  categories: readonly string[],
  storeId: string,
): BudgetStatus[] {
  return statuses.filter(({ budget }) => {
    if (!budget.active) return false
    const { target } = budget
    if (target === 'total') return true
    if ('category' in target) return categories.includes(target.category)
    return target.store.store_ids.includes(storeId)
  })
}

function categoryOf(target: BudgetTarget): string | null {
  return typeof target === 'object' && 'category' in target ? target.category : null
}

/**
 * How far over this budget the expense goes, `converted` being the amount in the budget's
 * currency (`null` when no rate is known); `null` when nothing breaks.
 */
export function overrunOf(status: BudgetStatus, converted: string | null): Overrun | null {
  if (converted === null || decimalCmp(converted, '0') !== 1) return null
  const over = decimalSub(converted, status.remaining)
  return over !== null && decimalCmp(over, '0') === 1
    ? { id: status.budget.id, over, currency: status.budget.currency, category: categoryOf(status.budget.target) }
    : null
}

/** What stays on the wallet after the expense (board 466320: «На карте останется 49 600 ₽»); `null` when it is not known. */
export function walletLeft(
  balances: Array<{ asset: { symbol: string }; quantity: string }>,
  symbol: string,
  amount: string,
): string | null {
  const held = balances.find((balance) => balance.asset.symbol === symbol)
  if (!held || decimalCmp(amount, '0') !== 1) return null
  return decimalSub(held.quantity, amount)
}
