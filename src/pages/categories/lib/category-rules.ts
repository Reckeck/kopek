import { isEssential, isPassive } from '@/shared/lib/categories'

/** How many rule texts the table's «Правила» column shows as chips before «+N». */
export const RULE_CHIPS = 2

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
  return rules.filter((rule) => rule.category === key).sort((left, right) => left.order - right.order)
}

/** Every category's rule texts in the order they run, by category key (one pass for the whole table). */
export function patternsByCategory(rules: readonly CategorizationRule[]): Map<string, string[]> {
  const byKey = new Map<string, string[]>()
  for (const rule of [...rules].sort((left, right) => left.order - right.order)) {
    byKey.set(rule.category, [...(byKey.get(rule.category) ?? []), rule.pattern])
  }
  return byKey
}

/** The chips of a «Правила» cell: the first texts and how many more there are («такси», «uber» +2). */
export function ruleChips(
  patterns: readonly string[] | undefined,
  limit = RULE_CHIPS,
): { shown: string[]; more: number } {
  const all = patterns ?? []
  return { shown: all.slice(0, limit), more: Math.max(0, all.length - limit) }
}
