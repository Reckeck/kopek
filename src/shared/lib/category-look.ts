import { type Component, type FunctionalComponent, h, shallowReactive } from 'vue'

import { isCategoryColor, lucideByName } from './category-icon-set'

/**
 * What the user gave categories: an icon (a lucide name, an emoji or a 1–2 character symbol) and the colour of its
 * circle, by key. The categories query fills it (`setCategoryLooks`), so every place that draws a category icon
 * through `categoryIcon` shows the user's choice without having the category at hand. Reactive: a render that asked
 * is redrawn when a look changes.
 */
const LOOKS = shallowReactive(new Map<string, { icon?: CategoryIcon; color?: string }>())

export function setCategoryLooks(categories: readonly Category[]) {
  const seen = new Set<string>()
  for (const category of categories) {
    if (!category.icon && !category.color) continue
    seen.add(category.key)
    const known = LOOKS.get(category.key)
    if (
      known?.icon?.kind === category.icon?.kind &&
      known?.icon?.value === category.icon?.value &&
      known?.color === category.color
    )
      continue
    LOOKS.set(category.key, { icon: category.icon, color: category.color })
  }
  for (const key of [...LOOKS.keys()]) if (!seen.has(key)) LOOKS.delete(key)
}

/** The look of one category, or `undefined` when it has none. */
export const categoryLookOf = (key: string) => LOOKS.get(key)

const GLYPHS = new Map<Component, Map<string, Component>>()

/** Glyph size as a share of the circle, by what is drawn: an emoji and one character fill more than two characters. */
function textSize(icon: CategoryIcon): number {
  return icon.kind === 'symbol' && [...icon.value].length > 1 ? 38 : 52
}

/** The circle with the user's mark: `size-full` of a sized badge, or of the size class the caller gave. */
export function glyph(icon: CategoryIcon | undefined, color: string | undefined, builtIn: Component): Component {
  const tint = isCategoryColor(color) ? color : 'neutral'
  const signature = `${icon?.kind ?? ''}|${icon?.value ?? ''}|${tint}`
  const cache = GLYPHS.get(builtIn) ?? new Map<string, Component>()
  GLYPHS.set(builtIn, cache)
  const known = cache.get(signature)
  if (known) return known
  const draw: FunctionalComponent = (_props, { attrs }) => {
    const sized = /(^|\s)size-/.test(String(attrs.class ?? ''))
    const text = icon && icon.kind !== 'lucide'
    const content = text
      ? h('span', { class: 'leading-none font-medium', style: { fontSize: `${textSize(icon)}cqmin` } }, icon.value)
      : h((icon && lucideByName(icon.value)) || builtIn, { class: 'size-[58%]', 'stroke-width': 1.75 })
    return h(
      'span',
      {
        class: ['inline-grid shrink-0 place-items-center rounded-full', sized ? '' : 'size-full'],
        style: { background: `var(--category-${tint})`, color: `var(--category-${tint}-ink)`, containerType: 'size' },
        'aria-hidden': 'true',
        'data-category-glyph': icon?.kind ?? 'color',
      },
      content,
    )
  }
  cache.set(signature, draw)
  return draw
}

/**
 * The component that draws the user's look of `key` (or of its parent: a subcategory wears it until it has its own),
 * or `undefined` when neither has one. A lucide icon with no colour is the icon itself, so the badge around it keeps
 * its own circle; a colour alone paints the circle around the `builtIn` icon.
 */
export function customCategoryIcon(key: string, builtIn: Component, parent?: string | null): Component | undefined {
  const look = LOOKS.get(key) ?? (parent ? LOOKS.get(parent) : undefined)
  if (!look) return undefined
  const coloured = isCategoryColor(look.color)
  if (look.icon?.kind === 'lucide' && !coloured) return lucideByName(look.icon.value)
  if (!look.icon && !coloured) return undefined
  return glyph(look.icon, look.color, builtIn)
}
