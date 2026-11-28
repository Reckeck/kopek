/** Minimal shape of vue-i18n's `t`. */
type Translate = (key: string) => string

/** A category's label: the user's name, else the built-in translation of its key. */
export function categoryLabel(category: Pick<Category, 'key' | 'name'>, t: Translate): string {
  if (category.name) return category.name
  // An uncategorised record has an empty key: no lookup (it only warned «categories.default.» in the console).
  if (!category.key) return ''
  const key = `categories.default.${category.key}`
  const known = t(key)
  return known === key ? category.key : known
}

/** Label for a bare key, looked up in a category list. */
export function categoryKeyLabel(key: string, categories: Category[] | undefined, t: Translate): string {
  const found = categories?.find((category) => category.key === key)
  return categoryLabel(found ?? { key, name: null }, t)
}

/**
 * `categoryKeyLabel` for a key a record points at: once the list is loaded, a key that is
 * neither in it nor a built-in is a deleted category (after a sync), shown as a placeholder.
 */
export function categoryKeyLabelOrDeleted(key: string, categories: Category[] | undefined, t: Translate): string {
  if (key && categories && !categories.some((category) => category.key === key)) {
    const builtIn = `categories.default.${key}`
    if (t(builtIn) === builtIn) return t('record.deleted')
  }
  return categoryKeyLabel(key, categories, t)
}

export const CATEGORY_GROUPS: CategoryGroup[] = ['income', 'fixed', 'daily', 'savings', 'service']

/** Everyday categories that count as a must until the user says otherwise; mirrors `DEFAULT_ESSENTIAL` in core. */
export const DEFAULT_ESSENTIAL: readonly string[] = [
  'groceries',
  'transport',
  'fuel',
  'medicine',
  'pharmacy',
  'household_chemicals',
  'pets',
  'therapy',
  'education',
  'repair',
  'family_help',
]

/** Whether spending in the category is mandatory: fixed always, everyday by flag or default. */
export function isEssential(category: Pick<Category, 'key' | 'group' | 'essential'>): boolean {
  if (category.group === 'fixed') return true
  if (category.group !== 'daily') return false
  return category.essential ?? DEFAULT_ESSENTIAL.includes(category.key)
}

/** Income from capital until the user says otherwise; mirrors `DEFAULT_PASSIVE` in core. */
export const DEFAULT_PASSIVE: readonly string[] = [
  'deposit_interest',
  'earn',
  'dividends',
  'coupons',
  'staking',
  'rent_income',
]

/** Whether income in the category is passive (from capital): income only, by flag or default. */
export function isPassive(category: Pick<Category, 'key' | 'group' | 'passive'>): boolean {
  if (category.group !== 'income') return false
  return category.passive ?? DEFAULT_PASSIVE.includes(category.key)
}

/** A category option of a picker; a subcategory names its `parent` and reads «Продукты › Вода» in `label`. */
export interface CategoryOption {
  value: string
  label: string
  group: string
  groupLabel: string
  /** The parent's key when this is a subcategory. */
  parent?: string
  /** The category's own name without the parent («Вода»). */
  name: string
}

/** The separator between a parent and its subcategory in one line: «Продукты › Вода». */
export const CATEGORY_PATH_SEPARATOR = ' › '

/**
 * Live categories of the given groups as picker options, grouped under the group's name; a subcategory comes right
 * after its parent, labelled with the parent's name in front («Продукты › Вода»).
 */
export function categoryOptions(
  categories: Category[] | undefined,
  t: Translate,
  groups: readonly CategoryGroup[] = ['daily', 'fixed', 'income', 'savings'],
): CategoryOption[] {
  const live = (categories ?? []).filter((category) => !category.archived)
  const byKey = new Map(live.map((category) => [category.key, category]))
  const option = (category: Category, group: CategoryGroup): CategoryOption => {
    const name = categoryLabel(category, t)
    const parent = category.parent ? byKey.get(category.parent) : undefined
    return {
      value: category.key,
      label: parent ? `${categoryLabel(parent, t)}${CATEGORY_PATH_SEPARATOR}${name}` : name,
      group,
      groupLabel: t(`categoryGroup.${group}`),
      parent: parent?.key,
      name,
    }
  }
  return groups.flatMap((group) => {
    const own = live.filter((category) => category.group === group)
    const roots = own.filter((category) => !category.parent || !byKey.has(category.parent))
    return roots.flatMap((root) => [
      option(root, group),
      ...own.filter((child) => child.parent === root.key).map((child) => option(child, group)),
    ])
  })
}

/**
 * The categories an operation carries as one line, subcategories of one parent together:
 * `[water, bread]` → «Продукты › Вода, Хлеб»; several parents are joined with « · ».
 */
export function categoriesText(keys: readonly string[], categories: Category[] | undefined, t: Translate): string {
  const parts: { parent: string | null; names: string[] }[] = []
  for (const key of keys) {
    const category = categories?.find((entry) => entry.key === key)
    const parentKey = category?.parent ?? null
    const name = categoryKeyLabel(key, categories, t)
    const same = parentKey ? parts.find((part) => part.parent === parentKey) : undefined
    if (same) same.names.push(name)
    else parts.push({ parent: parentKey, names: [name] })
  }
  return parts
    .map((part) =>
      part.parent
        ? `${categoryKeyLabel(part.parent, categories, t)}${CATEGORY_PATH_SEPARATOR}${part.names.join(', ')}`
        : part.names.join(', '),
    )
    .join(' · ')
}
