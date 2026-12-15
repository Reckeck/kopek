import type { TourStep } from './tours.types.ts'

/** purchase-items W2.2–W2.3, W4, in the window of «Что купили»: choosing from the product directory; typical purchases under the lines. */
export const PRODUCT_QUICK_STEPS: TourStep[] = [
  { target: 'quick-items-choose', key: 'quickAdd.itemsName', side: 'top' },
  { target: 'quick-items-typical', key: 'quickAdd.itemsTypical', side: 'top' },
]

/** A category's month: the burn-up, the limit's actions, six months, its operations, its products (purchase-items W2.4). */
export const MONEY_CATEGORY_TOUR: TourStep[] = [
  { target: 'basis-switch', key: 'reportBasis.switch', side: 'bottom' },
  { target: 'category-chart', key: 'budgetCategory.chart', side: 'bottom' },
  { target: 'category-actions', key: 'budgetCategory.actions', side: 'bottom' },
  { target: 'category-months', key: 'budgetCategory.months', side: 'top' },
  { target: 'category-operations', key: 'budgetCategory.operations', side: 'top' },
  { target: 'category-products', key: 'budgetCategory.products', side: 'top' },
]
