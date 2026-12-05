import type { QueryClient } from '@tanstack/vue-query'

import { invalidateVaultData } from '@/shared/lib/vault-data'

/** A programme or its points changed: the tree, the cashback report and the ledger read it. */
export function invalidateLoyalty(queryClient: QueryClient) {
  void invalidateVaultData(queryClient)
}
