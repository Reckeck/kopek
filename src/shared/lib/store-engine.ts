/**
 * D12: a wallet the crypto module reads (`Store.crypto_account_id`) takes no hand-made entry. The core refuses it on
 * the store itself (V16, `refuse_engine_wallet`) and looks at nothing above it, so a sub-account follows its own link,
 * not its parent's. The one predicate every picker and button of a hand-made operation asks.
 */
export const isEngineWallet = (store: Pick<Store, 'crypto_account_id'> | null | undefined): boolean =>
  Boolean(store?.crypto_account_id)

/** The wallets a hand-made operation may name: the list without the ones the module reads. */
export const withoutEngineWallets = (nodes: StoreTreeNode[]): StoreTreeNode[] =>
  nodes.filter((node) => !isEngineWallet(node.store))
