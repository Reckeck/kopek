import { isEssential, isPassive } from '@/shared/lib/categories'

/** What the category dialog sends: the name (`null` keeps the built-in label), the kind and the two flags. */
export interface CategoryDraft {
  name: string | null
  group: CategoryGroup
  /** Only an everyday category stores it; `null` keeps what it has. */
  essential: boolean | null
  /** Only an income category stores it; `null` keeps what it has. */
  passive: boolean | null
  /** «Период по умолчанию»: a new rule; with `clear_period_rule` it is taken off (never both). */
  period_rule?: PeriodRule
  clear_period_rule?: boolean
}

/** The dialog's fields. */
export interface CategoryForm {
  name: string
  group: CategoryGroup
  essential: boolean
  passive: boolean
}

/** The fields a dialog opens with: the category's own, or an empty one of `group`. */
export function formOf(category: Category | null, label: string, group: CategoryGroup): CategoryForm {
  if (!category) return { name: '', group, essential: false, passive: false }
  return { name: label, group: category.group, essential: isEssential(category), passive: isPassive(category) }
}

/**
 * The draft to save. A built-in category whose name was left as its translation keeps `null`, so it still follows the
 * language; a flag is sent only for the kind that reads it and only when it differs from what the category already has.
 */
export function draftOf(form: CategoryForm, before: Category | null, builtInLabel: string): CategoryDraft {
  const name = form.name.trim()
  const keepBuiltIn = before !== null && before.name === null && name === builtInLabel
  const now = { key: before?.key ?? '', group: form.group }
  const essentialBefore = before
    ? isEssential({ ...before, group: form.group })
    : isEssential({ ...now, essential: null })
  const passiveBefore = before ? isPassive({ ...before, group: form.group }) : isPassive({ ...now, passive: null })
  return {
    name: keepBuiltIn ? null : name,
    group: form.group,
    essential: form.group === 'daily' && form.essential !== essentialBefore ? form.essential : null,
    passive: form.group === 'income' && form.passive !== passiveBefore ? form.passive : null,
  }
}
