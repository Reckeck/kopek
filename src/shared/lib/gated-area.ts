import type { LocationQuery } from 'vue-router'

/**
 * A part of the app a level or a module can hide (spec app-levels D6): its routes, and its views of pages that stay.
 * One list per area; the router, the command palette, the navigation and «Что нового» all read it.
 */
export interface GatedArea {
  /** Route names that belong to the area. */
  readonly routes: readonly string[]
  /** `route` shows the view `?<key>=<value>`; `tour` is the view's tour id, which «Что нового» points at. */
  readonly views: readonly GatedView[]
}

export interface GatedView {
  route: string
  key: string
  value: string
  tour: string
}

/** Whether a route name belongs to the area. */
export function isAreaRoute(area: GatedArea, name: unknown): boolean {
  return typeof name === 'string' && area.routes.includes(name)
}

/** Whether a location shows the area: one of its routes, or its view of another page. */
export function isAreaLocation(area: GatedArea, name: unknown, query: LocationQuery = {}): boolean {
  return isAreaRoute(area, name) || area.views.some((view) => view.route === name && query[view.key] === view.value)
}

/** Whether a «Что нового» point (a route or a view's tour id) shows the area. */
export function isAreaPoint(area: GatedArea, route: string | undefined): boolean {
  return isAreaRoute(area, route) || area.views.some((view) => view.tour === route)
}

/** A «Что нового» entry: only the parts the gate reads. */
interface NewsEntry {
  points: { route?: string }[]
}

/**
 * «Что нового» without what points at a hidden area: its points go, and an entry left with none goes too. With the
 * area shown, everything stays.
 */
export function withoutHiddenArea<Entry extends NewsEntry>(
  entries: readonly Entry[],
  area: GatedArea,
  shown: boolean,
): Entry[] {
  if (shown) return [...entries]
  return entries.flatMap((entry) => {
    const points = entry.points.filter((point) => !isAreaPoint(area, point.route))
    return points.length || !entry.points.length ? [{ ...entry, points }] : []
  })
}
