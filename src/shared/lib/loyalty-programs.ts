import { type LoyaltyUnitName, registerLoyaltyPrograms } from './loyalty-units'
import { flattenStoreTree } from './store-tree'

/** Teaches the money formatter every loyalty programme of a store tree (see `loyalty-units`). */
export function registerStoreTreePrograms(tree: StoreTreeNode[]): void {
  registerLoyaltyPrograms(
    flattenStoreTree(tree).flatMap((node) =>
      node.store.loyalty
        ? [{ symbol: node.store.loyalty.points_symbol, unit: node.store.loyalty.unit as LoyaltyUnitName | undefined }]
        : [],
    ),
  )
}
