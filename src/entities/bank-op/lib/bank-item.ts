import type { MoneyFlow } from '@/shared/lib/money-flow'

type Translate = (key: string) => string

/** The items that wait for the user, as the core sorts them (newest first). */
export const pendingEntries = (entries: readonly BankInboxEntry[]): BankInboxEntry[] =>
  entries.filter((entry) => entry.item.state === 'pending')

/** Whether money came to the user's account. */
export const isIncoming = (kind: BankMove): boolean => kind === 'income' || kind === 'refund' || kind === 'transfer_in'

/** The colour and the sign of the sum, as the operations list has them. */
export function bankItemDirection(kind: BankMove): MoneyFlow {
  if (kind === 'transfer_in' || kind === 'transfer_out') return 'move'
  return isIncoming(kind) ? 'income' : 'expense'
}

/** «*4821»: the digits a bank names a card by. */
export const maskLabel = (mask: string | null | undefined): string => (mask ? `*${mask}` : '')

/** What the row is called: the shop, else what the bank did, else the notification's own title. */
export function bankItemTitle(entry: BankInboxEntry, translate: Translate): string {
  const { operation, text } = entry.item
  if (operation) return operation.merchant || translate(`bankPush.kind.${operation.kind}`)
  return text?.title || entry.bank_name
}
