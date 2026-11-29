/**
 * The counting rule of subcategories (spec «Subcategories»), as the core applies it: an operation counts once in every
 * category it carries and once in the parent of each of those. The mock's reports, limits and list filter share it.
 */

type CategoryTree = readonly Pick<Category, 'key' | 'parent'>[]

const parentOf = (key: string, categories: CategoryTree) =>
  categories.find((entry) => entry.key === key)?.parent ?? null

/** Every category an operation with `carried` counts in: the carried ones and their parents, each once. */
export function countedKeys(carried: readonly string[], categories: CategoryTree): string[] {
  const out: string[] = []
  for (const key of carried) {
    for (const each of [key, parentOf(key, categories)]) if (each !== null && !out.includes(each)) out.push(each)
  }
  return out
}

/** The top-level categories (roots) of `carried`, once per root; `['']` without any category. */
export function rootKeys(carried: readonly string[], categories: CategoryTree): string[] {
  if (!carried.length) return ['']
  return [...new Set(carried.map((key) => parentOf(key, categories) ?? key))]
}

/** The subcategories of `key`. */
export function childKeys(key: string, categories: CategoryTree): string[] {
  return categories.filter((entry) => entry.parent === key).map((entry) => entry.key)
}

/**
 * `TxFilter.category` over an operation's categories: `''` — without a category; a key — it or one of its
 * subcategories; with `exact` — the key itself and none of its subcategories («Без подкатегории»).
 */
export function matchesCategory(carried: readonly string[], key: string, exact: boolean, categories: CategoryTree) {
  if (key === '') return carried.length === 0
  if (!exact) return countedKeys(carried, categories).includes(key)
  const children = childKeys(key, categories)
  return carried.includes(key) && !carried.some((each) => children.includes(each))
}
