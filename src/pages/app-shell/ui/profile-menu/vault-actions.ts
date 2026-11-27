export type VaultActionId = 'switch' | 'transfer' | 'forget'

/**
 * The vault card's own actions (board 1040680; Q18), in order. Switching needs a password to come back with; sending
 * to another device works on any vault; forgetting works on the history row of the open vault. Lock is a navigation
 * row (the desktop sidebar has it); delete is not offered: the backend refuses to erase the open vault.
 */
export function vaultActionIds(encrypted: boolean, recent: RecentVault | undefined): VaultActionId[] {
  const ids: VaultActionId[] = encrypted ? ['switch'] : []
  ids.push('transfer')
  if (recent) ids.push('forget')
  return ids
}
