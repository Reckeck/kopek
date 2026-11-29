import type { QuickFormState } from './quick-form'

/** The two sides of a transfer: «Откуда» and «Куда». */
export type TransferSide = 'from' | 'to'

/** What one side of a transfer is set to: one of the own wallets, or a person or company (Q77). */
export type SidePick = { wallet: string } | { contact: string }

const WALLET = { from: 'storeId', to: 'toStoreId' } as const
const CONTACT = { from: 'fromContactId', to: 'toContactId' } as const

/** The wallet on a side, blank while a contact stands there. */
export const sideWallet = (form: QuickFormState, side: TransferSide) => form[WALLET[side]]

/** The contact on a side, blank for a wallet. */
export const sideContact = (form: QuickFormState, side: TransferSide) => form[CONTACT[side]]

/** Only one side of a transfer can be a contact: a side takes one unless the other side already is one. */
export function sideTakesContact(form: QuickFormState, side: TransferSide): boolean {
  return !sideContact(form, side === 'from' ? 'to' : 'from')
}

/**
 * One side of a transfer set to a wallet or a contact: the other of the two on that side is cleared. A contact makes
 * it a transfer to or from that contact (an exchange has wallets on both sides), the core's contact side.
 */
export function pickTransferSide(form: QuickFormState, side: TransferSide, pick: SidePick): QuickFormState {
  if ('contact' in pick) {
    return { ...form, kind: pick.contact ? 'transfer' : form.kind, [CONTACT[side]]: pick.contact, [WALLET[side]]: '' }
  }
  return { ...form, [WALLET[side]]: pick.wallet, [CONTACT[side]]: '' }
}
