import { flattenStoreTree } from '@/shared/lib/store-tree'

import { accountScope } from './account-automations'

/**
 * What the app does for an account by itself without an automation of «Мои автоматизации» (Q107): the deposit interest
 * it books on the 1st (`auto_accrue` of the terms), and the utility bills of a property paid from it. `via` names
 * the sub-account, `null` for the account itself; `day` is the day of the month, `null` when none is set.
 */
export type StandingLine =
  | { kind: 'interest'; storeId: string; via: string | null; day: number }
  | { kind: 'utility'; propertyId: string; property: string; via: string | null; day: number | null }

/** The core books auto interest for the past month on the 1st (`crates/money/src/interest.rs`). */
const INTEREST_DAY = 1

/** The day a property's bills are paid: its own pay day, else a housing item's due day. */
function payDay(property: Store | undefined, items: UtilityItem[]): number | null {
  if (property?.property?.utilities_pay_day) return property.property.utilities_pay_day
  for (const item of items) if ('housing' in item.kind && item.kind.housing.due_day) return item.kind.housing.due_day
  return null
}

/** The interest and utility lines of an account and its sub-accounts, interest first; one utility line per property. */
export function accountStanding(roots: StoreTreeNode[], utilities: UtilityItem[], accountId: string): StandingLine[] {
  return standingIn(roots, utilities, accountScope(roots, accountId))
}

/** The same lines for every account (the automations page without a «Счёт» filter): each names its account. */
export function everyStanding(roots: StoreTreeNode[], utilities: UtilityItem[]): StandingLine[] {
  const scope = new Map(flattenStoreTree(roots).map((node) => [node.store.id, node.store.name] as const))
  return standingIn(roots, utilities, scope)
}

function standingIn(
  roots: StoreTreeNode[],
  utilities: UtilityItem[],
  scope: Map<string, string | null>,
): StandingLine[] {
  const stores = new Map(flattenStoreTree(roots).map((node) => [node.store.id, node.store]))
  const interest: StandingLine[] = [...scope].flatMap(([storeId, via]) =>
    stores.get(storeId)?.deposit?.auto_accrue ? [{ kind: 'interest' as const, storeId, via, day: INTEREST_DAY }] : [],
  )
  const byProperty = new Map<string, UtilityItem[]>()
  for (const item of utilities) {
    if (!item.active || !item.store_id || !scope.has(item.store_id)) continue
    byProperty.set(item.property_id, [...(byProperty.get(item.property_id) ?? []), item])
  }
  const bills: StandingLine[] = [...byProperty].map(([propertyId, items]) => {
    const property = stores.get(propertyId)
    return {
      kind: 'utility',
      propertyId,
      property: property?.name ?? '',
      via: scope.get(items[0]?.store_id as string) ?? null,
      day: payDay(property, items),
    }
  })
  return [...interest, ...bills]
}
