import { isEssential, isPassive } from '@/shared/lib/categories'

/** The two cards of «Категории и правила» (boards 528789, 994844): spending and income; bookkeeping is in neither. */
export type CategorySection = 'spend' | 'income'

/** The spending kinds a spending category can be: everyday, fixed payments, savings. */
export const SPEND_GROUPS: readonly CategoryGroup[] = ['daily', 'fixed', 'savings']

/**
 * One row of the category tree: the category, how many rules lead to it, and its subcategories (one level: a
 * subcategory's `children` is always empty).
 */
export interface CategoryNode {
  category: Category
  rules: number
  children: CategoryNode[]
}

/** One piece of a row's subtitle: an i18n key under `categoryTree.sub.`, a count for the plural ones. */
export interface SubtitlePart {
  key: 'essential' | 'savings' | 'passive' | 'archived' | 'rules' | 'children'
  count?: number
}

/** Which card a category sits in; `service` (trading, fees, transfers) is bookkeeping and has none. */
export function sectionOf(group: CategoryGroup): CategorySection | null {
  if (group === 'income') return 'income'
  return SPEND_GROUPS.includes(group) ? 'spend' : null
}

/** Rules per category key. */
export function rulesByCategory(rules: readonly CategorizationRule[] | undefined): Map<string, number> {
  const counts = new Map<string, number>()
  for (const rule of rules ?? []) counts.set(rule.category, (counts.get(rule.category) ?? 0) + 1)
  return counts
}

/** The order of the kinds in the spending card (board 523587): everyday first, then fixed payments, then savings. */
const GROUP_RANK: Record<CategoryGroup, number> = { daily: 0, fixed: 1, savings: 2, income: 0, service: 3 }

/**
 * The section's categories as tree roots: by kind, in the stored order within one; archived ones last. Each root
 * carries its subcategories (live first, then archived); a subcategory whose parent is missing is a root itself.
 */
export function categoryForest(
  categories: readonly Category[] | undefined,
  rules: readonly CategorizationRule[] | undefined,
  section: CategorySection,
): CategoryNode[] {
  const counts = rulesByCategory(rules)
  const own = (categories ?? [])
    .filter((category) => sectionOf(category.group) === section)
    .sort((left, right) => GROUP_RANK[left.group] - GROUP_RANK[right.group])
  const keys = new Set(own.map((category) => category.key))
  const liveFirst = (list: Category[]) => [
    ...list.filter((entry) => !entry.archived),
    ...list.filter((entry) => entry.archived),
  ]
  const leaf = (category: Category): CategoryNode => ({ category, rules: counts.get(category.key) ?? 0, children: [] })
  const roots = liveFirst(own.filter((category) => !category.parent || !keys.has(category.parent)))
  return roots.map((category) => ({
    ...leaf(category),
    children: liveFirst(own.filter((child) => child.parent === category.key)).map(leaf),
  }))
}

/** Every node of a forest, roots and their subcategories. */
export function forestNodes(forest: readonly CategoryNode[]): CategoryNode[] {
  return forest.flatMap((node) => [node, ...node.children])
}

/** The line under a row (board: «обязательная · 5 подкатегорий · 3 правила»): what the category is, then its counts. */
export function subtitleParts(node: CategoryNode): SubtitlePart[] {
  const { category } = node
  const parts: SubtitlePart[] = []
  if (category.archived) parts.push({ key: 'archived' })
  if (category.group === 'savings') parts.push({ key: 'savings' })
  else if (isEssential(category)) parts.push({ key: 'essential' })
  if (isPassive(category)) parts.push({ key: 'passive' })
  if (node.children.length) parts.push({ key: 'children', count: node.children.length })
  if (node.rules) parts.push({ key: 'rules', count: node.rules })
  return parts
}
