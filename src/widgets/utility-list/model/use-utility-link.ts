import { useRoute } from 'vue-router'

import { utilityHereLink, utilityLink } from '../lib/utility-link'

/**
 * Where a utilities card's links go: the sheets of «Регулярные › Коммунальные», or — `inPlace`, on a property's own
 * page (Q74) — the same sheets over the page the card sits on.
 */
export function useUtilityLink(props: { propertyId?: string; inPlace?: boolean }) {
  const route = useRoute()
  return (sheet: Record<string, string>) =>
    props.inPlace ? utilityHereLink(sheet, route.query) : utilityLink(sheet, props.propertyId)
}
