/** The spending kinds are one side, income the other. */
const side = (group: CategoryGroup) => (group === 'income' ? 'income' : 'spend')

/**
 * Whether `source` may be dropped on `parent` (`null` = a section head, the top level): a top-level category of its
 * side that is not where it already is; a category with subcategories of its own never goes inside another one.
 */
export function dropAllowed(
  categories: readonly Category[] | undefined,
  source: Category,
  parent: Category | null,
): boolean {
  const list = categories ?? []
  if (!parent) return Boolean(source.parent)
  if (parent.key === source.key || parent.key === source.parent) return false
  if (parent.parent || parent.archived || parent.group === 'service') return false
  if (list.some((entry) => entry.parent === source.key)) return false
  return side(parent.group) === side(source.group)
}
