import { openQuickAdd } from '@/shared/lib/quick-add'

/**
 * The «Операция» chip of an account page: Quick add opens with the kind left to it (an expense, or the last one). No
 * `storeId` is sent: on an account's page Quick add starts on that account itself, or — for a bank with sub-accounts
 * or a group-only parent — on the sub-account it offers (`walletHere`), which a forced id would skip.
 */
export function openAccountOperation() {
  openQuickAdd()
}
