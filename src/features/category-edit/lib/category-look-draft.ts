import { CATEGORY_ICON_SET } from '@/shared/lib/category-icon-set'

/** The icon and the colour of a category as the icon dialog edits them; both absent is the built-in look. */
export interface CategoryLookDraft {
  icon?: CategoryIcon
  color?: string
}

export const lookOf = (category: Category | null): CategoryLookDraft => ({
  icon: category?.icon,
  color: category?.color,
})

export function sameLook(left: CategoryLookDraft, right: CategoryLookDraft): boolean {
  return left.icon?.kind === right.icon?.kind && left.icon?.value === right.icon?.value && left.color === right.color
}

/** The most characters a symbol may have (the core refuses more). */
export const SYMBOL_MAX = 2

/** A typed symbol cut to what the core accepts: no spaces, at most two characters (code points, so an emoji stays whole). */
export function cleanSymbol(typed: string): string {
  return [...typed.replace(/\s+/gu, '')].slice(0, SYMBOL_MAX).join('')
}

/**
 * The icons whose name or keywords (the locale's `categoryIcon.name.<name>`) contain `query`, in the grid's order; an
 * empty query keeps them all.
 */
export function matchingIcons(query: string, keywords: (name: string) => string) {
  const needle = query.trim().toLowerCase()
  if (!needle) return CATEGORY_ICON_SET
  return CATEGORY_ICON_SET.filter((entry) => `${entry.name} ${keywords(entry.name)}`.toLowerCase().includes(needle))
}

/** The `set_category_look` input for a look: both replaced as given, so a missing one clears it. */
export const lookInput = (key: string, look: CategoryLookDraft) => ({ key, icon: look.icon, color: look.color })
