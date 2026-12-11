import { countryName } from '@/shared/lib/country-name'

/** What a figure of a purchase says: money spent has a minus, a refund a plus. */
export const purchasePrice = (purchase: Pick<CryptoOpPurchase, 'price' | 'state'>): string | null => {
  if (!purchase.price) return null
  return purchase.state === 'refund' ? purchase.price : `-${purchase.price}`
}

/** «Invented City, Таиланд»: the city with the country by name; either alone when the other is not known. */
export function purchasePlace(purchase: Pick<CryptoPurchaseDetail, 'city' | 'country'>, locale: string): string {
  return [purchase.city?.trim(), purchase.country ? countryName(purchase.country, locale) : '']
    .filter(Boolean)
    .join(', ')
}

/** The wallet that shows a followed account: its operations lead to the wallet's page. */
export function walletOfAccount(nodes: readonly StoreTreeNode[], accountId: string): StoreTreeNode | null {
  for (const node of nodes) {
    if (node.store.crypto_account_id === accountId) return node
    const child = walletOfAccount(node.children, accountId)
    if (child) return child
  }
  return null
}

/** The leg an operation is told by: what came in of an exchange, else the first one; the others follow under it. */
export function mainLeg(legs: readonly CryptoOpLeg[]): { main: CryptoOpLeg | null; rest: CryptoOpLeg[] } {
  const main = legs.find((leg) => leg.direction === 'in') ?? legs[0] ?? null
  return { main, rest: legs.filter((leg) => leg !== main) }
}
