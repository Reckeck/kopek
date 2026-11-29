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

/**
 * The subtitle of the editor's «Значок» row for a look: «Своя иконка · Зелёный», or `null` when it is the built-in one
 * (the caller then says «по умолчанию» / «как у …»).
 */
export function lookSummary(look: CategoryLookDraft, t: (key: string) => string): string | null {
  const parts: string[] = []
  if (look.icon) parts.push(t(`categoriesScreen.edit.look.${look.icon.kind === 'lucide' ? 'icon' : look.icon.kind}`))
  if (look.color) parts.push(t(`categoryIcon.colors.${look.color}`))
  if (!parts.length) return null
  return parts.map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' · ')
}
