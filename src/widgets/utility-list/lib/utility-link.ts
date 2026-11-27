import type { RouteLocationRaw } from 'vue-router'

/**
 * «Регулярные › Коммунальные» (`?view=utilities`, Q33) with one of its sheets open: `meter` (readings), `bill`, `history`,
 * `item=<id>` (an item's card) or `item=new`. The property stays in the address when one was asked for.
 */
export function utilityLink(sheet: Record<string, string>, propertyId?: string): RouteLocationRaw {
  return {
    name: 'money-regular',
    query: { view: 'utilities', ...(propertyId ? { property: propertyId } : {}), ...sheet },
  }
}
