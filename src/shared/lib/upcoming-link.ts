import type { LocationQuery, RouteLocationRaw } from 'vue-router'

import { entityLocation } from './entity-link'

/** Where an upcoming item leads: a route, the card of an entity, or nowhere. */
export type UpcomingLink = { route: RouteLocationRaw } | { entity: EntityRef } | null

/**
 * The one place that says what a row of an upcoming list opens (Home «Ближайшие 7 дней», «Ещё в ноябре», the payments
 * calendar, «Впереди»): an automation its editor in «Автоматизации» (`?edit=`, the kind found there), a reminder its card, a loan or a debt its account, a utility
 * item the utilities page, a failed or unconfirmed run the journal.
 */
export function upcomingLink(item: Pick<UpcomingItem, 'kind' | 'source_id' | 'store_id'>): UpcomingLink {
  switch (item.kind) {
    case 'automation':
      return item.source_id ? { route: { name: 'automations', query: { edit: item.source_id } } } : null
    case 'housing':
      return { route: { name: 'money-upcoming', query: { view: 'utilities' } } }
    case 'loan_payment':
    case 'debt':
      return item.store_id ? { entity: { kind: 'store', id: item.store_id } } : null
    case 'reminder':
      return item.source_id
        ? { entity: { kind: 'reminder', id: item.source_id } }
        : { route: { name: 'notifications', query: { view: 'reminders' } } }
    case 'rejected_run':
    case 'unconfirmed_run':
      return { route: { name: 'automations-journal' } }
    default:
      return null
  }
}

/** The address a RouterLink takes for `upcomingLink`: an entity opens as a card over the current screen. */
export function upcomingLocation(
  item: Pick<UpcomingItem, 'kind' | 'source_id' | 'store_id'>,
  query: LocationQuery,
): RouteLocationRaw | null {
  const link = upcomingLink(item)
  if (!link) return null
  return 'route' in link ? link.route : entityLocation(link.entity, query)
}
