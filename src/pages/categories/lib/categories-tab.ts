import { isEssential, isPassive } from '@/shared/lib/categories'

/** The two tabs of «Категории и правила» (board 528789 «Segmented control»). */
export type CategoriesTab = 'categories' | 'rules'

export const CATEGORIES_TABS: readonly CategoriesTab[] = ['categories', 'rules']

/** The tab of `?tab=`: the rules when it says so, else the categories. */
export function tabOf(query: unknown): CategoriesTab {
  return query === 'rules' ? 'rules' : 'categories'
}

/** The rules the «Правила» card of the categories tab shows (board 994844 shows two); the tab shows them all. */
export const RULES_PREVIEW = 3

/** The editor's «Правила» row: how many lead to the category and the first one's text — «1 · «Святой источник»». */
export function rulesValue(rules: readonly CategorizationRule[], key: string): string {
  const own = rulesOf(rules, key)
  return own.length ? `${own.length} · «${own[0].pattern}»` : ''
}

/** The «Отметка» column: a must-have spending, passive income, or nothing. */
export function markOf(category: Category): 'essential' | 'passive' | null {
  if (isPassive(category)) return 'passive'
  return isEssential(category) ? 'essential' : null
}

/** A category's own rules in the order they run. */
export function rulesOf(rules: readonly CategorizationRule[], key: string): CategorizationRule[] {
  return rules.filter((rule) => rule.category === key)
}
