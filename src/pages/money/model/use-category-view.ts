import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { useI18n } from 'vue-i18n'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { useBudgetRows } from '@/widgets/budget-sheets'
import { useCardPurchases } from '@/entities/crypto-tx'
import { useConversions } from '@/entities/currency'
import { useMonthBalance, useReport } from '@/entities/report'
import { call } from '@/shared/api/ipc'
import { useCategories } from '@/shared/api/queries'
import { categoryKeyLabel } from '@/shared/lib/categories'
import { lastDay } from '@/shared/lib/drill'
import { localDate } from '@/shared/lib/planning'
import { currentMonth, shiftMonth } from '@/shared/lib/period'
import { accountContactId } from '@/shared/lib/transactions'
import { useTxContext } from '@/shared/lib/tx-context'
import { emptyTxFilter } from '@/shared/lib/tx-filter'
import { useReportBasisStore } from '@/shared/store'

import {
  CATEGORY_MONTHS,
  burnUp,
  categoryMonths,
  categoryPlaces,
  categorySpends,
  limitCrossed,
  monthsSummary,
  purchaseSpends,
} from '../lib/category-view'
import { monthBalanceFilter } from '@/widgets/budget-sheets'
import { ownLimitOf, subcategoryTree } from '../lib/subcategory-view'
import { useMonthSubcategories } from './use-month-subcategories'

/** How many operations of the month the screen reads: «Где» and the burn-up add them all up. */
const MONTH_OPERATIONS = 500

/**
 * A category's month (phone 475463, desktop 476072): its limit and what it spent, the burn-up day by day, the last six
 * months from the categories report, the places it was spent at and its operations. `key` is the category's key,
 * `shownMonth` the month the Budget showed (the running one by default).
 */
export function useCategoryView(key: MaybeRefOrGetter<string>, shownMonth?: string) {
  const { t } = useI18n()
  const running = currentMonth()
  const month = shownMonth ?? running
  /** A closed month (`?month=` from the Budget): it is gone whole, and its spending comes from the report. */
  const isPast = month !== running
  const today = isPast ? lastDay(month) : localDate(new Date())
  const days = Number(lastDay(month).slice(8))
  const category = computed(() => toValue(key))
  const categories = useCategories()
  const names = useTxContext()
  const name = computed(() => categoryKeyLabel(category.value, categories.data.value, t))

  const budgets = useBudgetRows()
  /** The category's monthly limit in force, with its status. */
  const row = computed(() =>
    budgets.rows.value.find(
      (item) =>
        item.budget.active &&
        item.budget.period === 'month' &&
        typeof item.budget.target === 'object' &&
        'category' in item.budget.target &&
        item.budget.target.category === category.value,
    ),
  )
  const budget = computed(() => row.value?.budget ?? null)
  const limit = computed(() => (budget.value ? Number(budget.value.limit) : null))

  const filter = computed(() => emptyTxFilter({ from: `${month}-01`, to: lastDay(month), category: category.value }))

  const operations = useQuery({
    queryKey: computed(() => ['transactions', 'page', 'category', filter.value]),
    queryFn: () => call<TxPage>('list_transactions_page', { filter: filter.value, offset: 0, limit: MONTH_OPERATIONS }),
    placeholderData: keepPreviousData,
  })

  /** The card purchases the category's figure counts beside the journal's payments (card-fx D20). */
  const purchases = useCardPurchases(() => [{ from: `${month}-01`, to: lastDay(month), category: category.value }])
  const fx = useConversions(computed(() => purchases.rows.value.length > 0))

  const currency = computed(() => budget.value?.currency ?? null)
  const reading = useReportBasisStore()
  const report = useReport('categories', () => ({
    scope: { store_ids: [], include_children: true },
    from: shiftMonth(month, 1 - CATEGORY_MONTHS),
    to: month,
    year: null,
    currency: currency.value,
    real_terms: false,
    basis: reading.basis,
  }))
  const months = computed(() => {
    const data = report.data.value
    return categoryMonths(data && 'categories' in data ? data.categories : null, category.value)
  })
  const reportCurrency = computed(() => {
    const data = report.data.value
    return data && 'categories' in data ? data.categories.meta.currency : (currency.value ?? undefined)
  })
  /** The month spent as the limit counts it; the report's month without a limit, and always for a closed month. */
  const spent = computed(() =>
    !isPast && row.value?.status ? Number(row.value.status.spent) : (months.value.at(-1)?.spent ?? 0),
  )
  const spentCurrency = computed(() => currency.value ?? reportCurrency.value)

  const placeOf = (side: AccountRef) => {
    const contact = accountContactId(side)
    return contact ? names.contactName(contact) : names.sideLabel(side)
  }
  /** The category's subcategories: its operations and the month's subcategory rows count them (spec «Subcategories»). */
  const children = computed(() =>
    (categories.data.value ?? []).filter((entry) => entry.parent === category.value).map((entry) => entry.key),
  )
  const parent = computed(
    () => (categories.data.value ?? []).find((entry) => entry.key === category.value)?.parent ?? null,
  )
  const subcategories = useMonthSubcategories(month, currency)
  const tree = computed(() =>
    children.value.length
      ? subcategoryTree(subcategories.data.value, category.value, (key) => ownLimitOf(budgets.rows.value, key))
      : null,
  )
  const spends = computed(() => [
    ...categorySpends(operations.data.value?.items ?? [], category.value, placeOf, children.value),
    ...purchaseSpends(purchases.rows.value, (amount, from) => fx.convertTo(amount, from, 'usd')),
  ])
  const burn = computed(() => burnUp(spends.value, month, days, today, spent.value))
  const crossed = computed(() => limitCrossed(burn.value, limit.value))
  const places = computed(() => categoryPlaces(spends.value, spent.value))
  /** The limit on «Полгода» only when the report came in the limit's currency. */
  const monthsLimit = computed(() =>
    currency.value && reportCurrency.value?.toLowerCase() === currency.value.toLowerCase() ? limit.value : null,
  )
  const summary = computed(() => monthsSummary(months.value, monthsLimit.value))
  const over = computed(() => (limit.value === null ? 0 : Math.max(0, spent.value - limit.value)))

  const balance = useMonthBalance(() => monthBalanceFilter(month))
  const carry = computed(() => (balance.data.value ? balance.data.value.carry_since !== null : null))

  return {
    today,
    month,
    isPast,
    days,
    category,
    name,
    budgets,
    row,
    children,
    parent,
    subcategories,
    tree,
    budget,
    limit,
    filter,
    operations,
    spends,
    report,
    months,
    monthsLimit,
    reportCurrency,
    spent,
    spentCurrency,
    burn,
    crossed,
    places,
    summary,
    over,
    carry,
  }
}

export type CategoryView = ReturnType<typeof useCategoryView>
