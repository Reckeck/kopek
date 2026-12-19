import type { LocationQuery, RouteLocationRaw } from 'vue-router'

/**
 * «Регулярные › Коммунальные» (`?view=utilities`, Q33) with one of its sheets open: `meter` (readings), `bill`, `history`,
 * `item=<id>` (an item's card) or `item=new`. The property stays in the address when one was asked for.
 */
export function utilityLink(sheet: Record<string, string>, propertyId?: string): RouteLocationRaw {
  return {
    name: 'money-upcoming',
    query: { view: 'utilities', ...(propertyId ? { property: propertyId } : {}), ...sheet },
  }
}

/**
 * The same sheet opened where the cards are (owner Q74, 29.11: utilities live on the property's page): the current
 * address with the sheet's key added, so «Назад» closes it and the page stays.
 */
export function utilityHereLink(sheet: Record<string, string>, query: LocationQuery): RouteLocationRaw {
  return { query: { ...query, ...sheet } }
}
