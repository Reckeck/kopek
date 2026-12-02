/**
 * «Настроить» of Home (spec redesign A, row 04 Home; D13: only the drawn blocks): which blocks show and in what order.
 * Kept in this browser (`home.layout`), like the other local view preferences; a missing or broken entry is the default.
 */
export const HOME_BLOCKS = ['figures', 'todo', 'taxes', 'upcoming', 'accounts', 'recent', 'where', 'forecast'] as const
export type HomeBlock = (typeof HOME_BLOCKS)[number]

/** The drawn order: a desktop reads the figures, what needs action, the lists, then the rest (boards 459404, 460443). */
export const DEFAULT_ORDER: Record<'desktop' | 'phone', HomeBlock[]> = {
  desktop: ['figures', 'todo', 'taxes', 'upcoming', 'accounts', 'recent', 'where', 'forecast'],
  phone: ['figures', 'accounts', 'todo', 'taxes', 'recent', 'upcoming', 'where', 'forecast'],
}

export interface HomeLayout {
  /** The user's order; `null` keeps each device's drawn one. */
  order: HomeBlock[] | null
  hidden: HomeBlock[]
}

export const DEFAULT_LAYOUT: HomeLayout = { order: null, hidden: [] }
export const HOME_LAYOUT_KEY = 'home.layout'

const isBlock = (value: unknown): value is HomeBlock => HOME_BLOCKS.includes(value as HomeBlock)

/** A stored layout, cleaned: unknown blocks dropped, a block missing from the order added at its end. */
export function parseLayout(raw: string | null | undefined): HomeLayout {
  try {
    const parsed = JSON.parse(raw ?? 'null') as Partial<HomeLayout> | null
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_LAYOUT }
    const hidden = Array.isArray(parsed.hidden) ? [...new Set(parsed.hidden.filter(isBlock))] : []
    if (!Array.isArray(parsed.order)) return { order: null, hidden }
    const known = [...new Set(parsed.order.filter(isBlock))]
    return { order: [...known, ...HOME_BLOCKS.filter((block) => !known.includes(block))], hidden }
  } catch {
    return { ...DEFAULT_LAYOUT }
  }
}

/** Every block in the order it stands on this device. */
export function orderOf(layout: HomeLayout, device: 'desktop' | 'phone'): HomeBlock[] {
  return layout.order ?? DEFAULT_ORDER[device]
}

/** The blocks Home draws on this device, in order. */
export function shownBlocks(layout: HomeLayout, device: 'desktop' | 'phone'): HomeBlock[] {
  return orderOf(layout, device).filter((block) => !layout.hidden.includes(block))
}

/**
 * One step up (`-1`) or down (`1`) among the blocks Home draws (`visible`, default every block) in this device's order;
 * the result is the user's order from then on. A block a level or module hides is stepped over.
 */
export function moveBlock(
  layout: HomeLayout,
  device: 'desktop' | 'phone',
  block: HomeBlock,
  delta: -1 | 1,
  visible: readonly HomeBlock[] = orderOf(layout, device),
): HomeLayout {
  const order = [...orderOf(layout, device)]
  const neighbour = visible[visible.indexOf(block) + delta]
  const from = order.indexOf(block)
  const to = neighbour === undefined ? -1 : order.indexOf(neighbour)
  if (from < 0 || to < 0) return layout
  order.splice(from, 1)
  order.splice(to, 0, block)
  return { ...layout, order }
}

export function toggleBlock(layout: HomeLayout, block: HomeBlock, shown: boolean): HomeLayout {
  const hidden = layout.hidden.filter((entry) => entry !== block)
  return { ...layout, hidden: shown ? hidden : [...hidden, block] }
}
