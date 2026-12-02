import type { PendingAttachment } from '@/features/attachment-edit'
import { hasContactSide, quickDebtEffect } from '@/features/debt-manage'
import { type QuickFormState, type QuickKind, quickTransferSides } from '@/features/transaction-create'
import { positiveAmount } from '@/shared/lib/form'
import { isFiatCode } from '@/shared/lib/format'
import { taxPlaces } from '@/shared/lib/purchase-tax'

import { receiptError } from './quick-receipt'
import { type PurchaseTaxDraft, taxesError, taxesOf } from './quick-taxes'
import { type WithheldDraft, emptyWithheld, withheldError, withheldOf } from './quick-withheld'

/** True for a transfer with exactly one contact side: only that one can be a loan. The one home of the rule. */
export function quickContactSide(form: QuickFormState): boolean {
  if (form.kind !== 'transfer') return false
  const { from, to } = quickTransferSides(form)
  return hasContactSide(from, to)
}

/** The rare fields of the quick form, behind «More». All of them are optional. */
export interface QuickMore {
  /** The fee, in the wallet's own asset. */
  fee: string
  /** Who was paid (an expense) or who paid (an income), as free text. */
  payee: string
  /** A property wallet the operation belongs to. */
  propertyId: string
  /** A `Chain` name, or blank for none. */
  network: string
  txHash: string
  /** A transfer to or from a contact that comes back later. */
  asDebt: boolean
  /** A shared event the expense is linked to as a purchase, or blank for none. */
  eventId: string
  /** «По чеку» (a payment): what the receipt says, when it is in another currency than the paid asset. */
  receiptAmount: string
  /** The receipt's currency code (lower case), blank until chosen. */
  receiptCurrency: string
  /** «Налоги по чеку» (a payment): the tax lines of the receipt, typed as a percent or an amount. */
  taxes: PurchaseTaxDraft[]
  /** «Налог удержан» (an income): the tax the payer withheld; the form's amount is what arrived. */
  withheld: WithheldDraft
  files: PendingAttachment[]
}

export type QuickMoreField =
  | 'fee'
  | 'payee'
  | 'property'
  | 'network'
  | 'debt'
  | 'event'
  | 'receipt'
  | 'taxes'
  | 'withheld'
  | 'files'

export function emptyQuickMore(): QuickMore {
  return {
    fee: '',
    payee: '',
    propertyId: '',
    network: '',
    txHash: '',
    asDebt: false,
    eventId: '',
    receiptAmount: '',
    receiptCurrency: '',
    taxes: [],
    withheld: emptyWithheld(),
    files: [],
  }
}

/** What the operation's wallets allow (owner, 27.11: «Ещё» follows the picked data). */
export interface MoreContext {
  /** Only cash takes part: cash has no fee. */
  cashOnly: boolean
  /** The vault has a property wallet to link to. */
  property: boolean
}

/** No wallet known yet: every field the kind has. */
export const OPEN_CONTEXT: MoreContext = { cashOnly: false, property: true }

/** The context of the wallets taking part (`kinds`, unknown ones left out). */
export function moreContextOf(kinds: readonly StoreKind[], property: boolean): MoreContext {
  if (!kinds.length) return { ...OPEN_CONTEXT, property }
  return {
    cashOnly: kinds.every((kind) => kind === 'cash'),
    property,
  }
}

/**
 * Which rare fields a kind has: a payee only where money meets someone, a loan only on a transfer
 * with a contact on one side (`contactSide`), an event only on an expense; then the wallets decide
 * (`context`): a fee not for cash alone, a property only when one exists. No network or tx hash: crypto operations
 * come from the address and exchange sync, nobody types them in (owner, 27.11).
 */
export function moreFieldsOf(
  kind: QuickKind,
  contactSide = false,
  context: MoreContext = OPEN_CONTEXT,
): QuickMoreField[] {
  return kindFields(kind, contactSide).filter(
    (field) => (field !== 'fee' || !context.cashOnly) && (field !== 'property' || context.property),
  )
}

function kindFields(kind: QuickKind, contactSide: boolean): QuickMoreField[] {
  if (kind === 'convert') return ['fee', 'property', 'files']
  if (kind === 'transfer') return contactSide ? ['fee', 'debt', 'property', 'files'] : ['fee', 'property', 'files']
  if (kind === 'payment') return ['fee', 'receipt', 'taxes', 'payee', 'property', 'event', 'files']
  if (kind === 'topup') return ['fee', 'withheld', 'payee', 'property', 'files']
  return ['fee', 'payee', 'property', 'files']
}

/** How many rare fields hold a value: the badge of the «More» button. */
export function filledMoreCount(
  more: QuickMore,
  kind: QuickKind,
  contactSide = false,
  context: MoreContext = OPEN_CONTEXT,
): number {
  const filled: Record<QuickMoreField, boolean> = {
    fee: more.fee.trim() !== '',
    payee: more.payee.trim() !== '',
    property: more.propertyId !== '',
    network: more.network !== '' || more.txHash.trim() !== '',
    debt: more.asDebt,
    event: more.eventId !== '',
    receipt: more.receiptAmount.trim() !== '',
    taxes: more.taxes.length > 0,
    withheld: more.withheld.amount.trim() !== '' || more.withheld.gross.trim() !== '',
    files: more.files.length > 0,
  }
  return moreFieldsOf(kind, contactSide, context).filter((field) => filled[field]).length
}

/** The receipt amount of the rare fields as the backend takes it; `null` while the amount is blank. */
export function receiptOf(more: QuickMore): ReceiptAmount | null {
  const amount = more.receiptAmount.trim()
  return amount ? { amount, currency: more.receiptCurrency.trim().toLowerCase() } : null
}

/** What the receipt totals (its amount when typed, else the paid one) and the places its currency rounds to. */
export function taxBaseOf(more: QuickMore, paid: string, paidSymbol: string): { total: string; places: number } {
  const receipt = more.receiptAmount.trim()
  const currency = receipt ? more.receiptCurrency : paidSymbol
  return { total: receipt || paid.trim(), places: taxPlaces(isFiatCode(currency)) }
}

/** What is wrong in «Налоги по чеку» (said on save under the field); `null` for a kind without it or when all is well. */
export function taxesFieldError(form: QuickFormState, more: QuickMore, paidSymbol: string): string | null {
  if (!moreFieldsOf(form.kind).includes('taxes')) return null
  const { total, places } = taxBaseOf(more, form.amount, paidSymbol)
  return taxesError(total, more.taxes, places)
}

/** What is wrong in the rare fields (said on save, rule 13); `null` when all is well. */
export function moreError(more: QuickMore): string | null {
  return more.fee.trim() === '' ? null : positiveAmount(more.fee)
}

/** The messages under the rare fields, said on save (rule 13). */
export function moreErrors(form: QuickFormState, more: QuickMore, paidSymbol: string) {
  return {
    fee: moreError(more),
    receipt: receiptError(form.kind, more, paidSymbol),
    taxes: taxesFieldError(form, more, paidSymbol),
    withheld: moreFieldsOf(form.kind).includes('withheld') ? withheldError(form.amount, more.withheld) : null,
  }
}

/** The backend input with the rare fields put in. A field the kind does not have is left out. */
export function applyMore(
  input: TransactionInput,
  more: QuickMore,
  asset: AssetRef,
  form: QuickFormState,
  context: MoreContext = OPEN_CONTEXT,
): TransactionInput {
  const fields = moreFieldsOf(form.kind, quickContactSide(form), context)
  const has = (field: QuickMoreField) => fields.includes(field)
  const ident: AssetIdent = {
    symbol: asset.symbol,
    name: asset.name,
    coingecko_id: asset.coingecko_id,
    chain: asset.chain,
    contract: asset.contract,
  }
  const fee: FeeInput | null = has('fee') && more.fee.trim() ? { asset: ident, amount: more.fee.trim() } : null
  const network = has('network') && more.network ? (more.network as Chain) : null
  const txHash = has('network') && more.txHash.trim() ? more.txHash.trim() : null
  const payee: AccountRef | null = has('payee') && more.payee.trim() ? { raw: more.payee.trim() } : null
  const common: TxCommonInput = { ...input.common }
  if (has('property') && more.propertyId) common.property_id = more.propertyId
  const receipt = has('receipt') ? receiptOf(more) : null
  if (receipt) common.receipt = receipt
  if (has('taxes')) {
    const { total, places } = taxBaseOf(more, form.amount, asset.symbol)
    common.tax = { ...(common.tax ?? {}), purchase: taxesOf(total, more.taxes, places) }
  }
  const withheld = has('withheld') ? withheldOf(form.amount, more.withheld) : null
  if (withheld || common.tax?.withheld) common.tax = { ...common.tax, withheld: withheld ?? undefined }

  switch (input.type) {
    case 'payment':
      return { ...input, common, fee, to: payee, details: { ...input.details, network, tx_hash: txHash } }
    case 'topup':
      return { ...input, common, fee, from: payee, details: { ...input.details, network, tx_hash: txHash } }
    case 'transfer':
      return {
        ...input,
        common,
        fee,
        network,
        tx_hash: txHash,
        debt: quickDebtEffect(input.from, input.to, has('debt') && more.asDebt),
      }
    case 'convert':
      return { ...input, common, fee }
    default:
      return { ...input, common }
  }
}
