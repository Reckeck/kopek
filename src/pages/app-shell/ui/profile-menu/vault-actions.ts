export type VaultActionId = 'lock' | 'switch' | 'saveCopy' | 'transfer' | 'forget'

/**
 * The vault's actions (board 1040680), in order. Lock and switch need a password to come back
 * with; sending to another device works on any vault; copy and forget work on the history row of
 * the open vault. Delete is not offered: the backend refuses to erase the open vault.
 */
export function vaultActionIds(encrypted: boolean, recent: RecentVault | undefined): VaultActionId[] {
  const ids: VaultActionId[] = encrypted ? ['lock', 'switch'] : []
  if (recent) ids.push('saveCopy')
  ids.push('transfer')
  if (recent) ids.push('forget')
  return ids
}
