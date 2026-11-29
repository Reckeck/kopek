import { categoryLabel } from '@/shared/lib/categories'

type Translate = (key: string) => string

/** The spending kinds share one side, income is the other (the core's «расходы/доходы»). */
const sideOf = (group: CategoryGroup) => (group === 'income' ? 'income' : group === 'service' ? 'service' : 'spend')

/**
 * The categories `category` may go inside (boards 523170 / 999789, «Внутри категории» of 522956): live top-level user
 * categories of its side, never itself. A category with subcategories of its own has none — one level only.
 * `group` is the side of a new category (no `category` yet). Its own kind comes first, then the other spending kinds.
 */
export function parentCandidates(
  categories: readonly Category[] | undefined,
  category: Category | null,
  group: CategoryGroup,
): Category[] {
  const list = categories ?? []
  if (category && list.some((entry) => entry.parent === category.key)) return []
  const own = category?.group ?? group
  const side = sideOf(own)
  const rank = (entry: Category) => (entry.group === own ? 0 : 1)
  return list
    .filter(
      (entry) =>
        !entry.parent &&
        !entry.archived &&
        entry.key !== category?.key &&
        entry.group !== 'service' &&
        sideOf(entry.group) === side,
    )
    .sort((left, right) => rank(left) - rank(right))
}

/** Whether a category may be moved at all: a user category without subcategories of its own. */
export function canMove(categories: readonly Category[] | undefined, category: Category): boolean {
  return category.group !== 'service' && !(categories ?? []).some((entry) => entry.parent === category.key)
}

/** A subcategory's line «Транспорт › Такси» (the move list's «станет: …»). */
export function pathOf(parent: Category, child: Pick<Category, 'key' | 'name'>, t: Translate): string {
  return `${categoryLabel(parent, t)} › ${categoryLabel(child, t)}`
}
