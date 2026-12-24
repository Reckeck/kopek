import { periodProblem, spansMonths, spreadMessage, spreadProblem } from '@/entities/operation-period'
import { i18n } from '@/shared/config/i18n'
import { assetKey } from '@/shared/lib/asset-ref'
import { MAX_PERIOD_DAYS } from '@/shared/lib/limits'
import { dateBoundsError, keepOriginalMoment } from '@/shared/lib/datetime'
import { positiveAmount, required, type FieldError } from '@/shared/lib/form'

import { type QuickPart, partErrors, partsInput, partsValid } from './exchange-parts'
import { foreignReceipt, isForeignPayment, paidAmount } from './foreign-charge'
import { type QuickItem, itemsDiscountInput, itemsError, itemsInput, leavePaidFirst } from './purchase-items'
import type { QuickExpected } from './quick-expected'
import type { QuickTemplatePick } from './quick-template'
import { identOf } from './reconcile'

/** The kinds of the quick form: spending, income, a move between two wallets, an exchange of one currency for another. */
export type QuickKind = 'payment' | 'topup' | 'transfer' | 'convert'
export const QUICK_KINDS: readonly QuickKind[] = ['payment', 'topup', 'transfer', 'convert']

/** Kinds that name a second wallet instead of a category. */
export const isTwoWalletKind = (kind: QuickKind) => kind === 'transfer' || kind === 'convert'

export interface QuickFormState {
  kind: QuickKind
  storeId: string
  /** A transfer's or an exchange's destination wallet. */
  toStoreId: string
  /** A transfer to a contact instead of a wallet (a loan out); blank for a wallet. */
  toContactId: string
  /** A transfer from a contact instead of a wallet (a loan in); blank for a wallet. */
  fromContactId: string
  /** Plain decimal, `12345.67`; for an exchange, what is given. */
  amount: string
  /** The user left the amount empty and the tags of «Что купили» make it: their sum, until he types his own. */
  amountFromItems?: boolean
  /** An exchange's received amount, in the destination wallet's currency. */
  toAmount: string
  /** The categories of an expense or income: one, or several subcategories (owner 27.11). */
  categories: string[]
  /** Local `YYYY-MM-DDTHH:mm`; blank means now. */
  timestamp: string
  /** The counterparty's contact id; blank means nobody. */
  contactId: string
  /** A free note. */
  note: string
  /**
   * The currency of the amount on cash or an unbound bank account (any fiat, Q3/Q71); blank = the wallet's own asset.
   * For a transfer or an exchange, the currency given from `storeId`.
   */
  assetCode: string
  /** A transfer's or an exchange's currency received on `toStoreId` when it takes any fiat; blank = its own asset. */
  toAssetCode: string
  /**
   * Paying in another currency (card-fx D2): the price's currency, lower case; blank = the amount is in the account's
   * own asset. While it is set, `amount` is the price and `charged` what left the account.
   */
  priceCode: string
  /** What left the account in a foreign payment («Списано»), in the account's asset (`chargedCode`). */
  charged: string
  /** The user typed `charged` himself: it is a statement's figure, not the proposal (card-fx D3). */
  chargedOwn: boolean
  /** The asset the charge is in when the account holds several; blank = its main one. */
  chargedCode: string
  /** «Что купили» (purchase-items W1.3); `paidFirst`: the charge is on top, the tags in `priceCode` make `amount`. */
  items: QuickItem[]
  /** «Скидка на чек» (item-discount), as typed; `itemsDiscountPct` — in percent of what the lines paid. */
  itemsDiscount?: string
  itemsDiscountPct?: boolean
  paidFirst: boolean
  /** An exchange's own rate, given for one got (Q81); blank = the market's, which is not stored. */
  rate: string
  /** Q125: an exchange's other receiving wallets; `toStoreId` gets what they leave of `toAmount`. Empty: one wallet. */
  toParts: QuickPart[]
  /** «За что» of an income or an expense (spec redesign-b B3); `null` is the month of the date. */
  period: OpPeriod | null
  /**
   * The period is the user's own (picked, removed, or the stored one of an edit): no rule fills it. A new operation with
   * an own empty period says «really none» (`no_period_rule`); otherwise its main category's rule fills the chip.
   */
  periodOwn: boolean
  /** How a period over several months is cut into months (B6); `null` counts it whole in the month of the date (B7). */
  spread: Spread | null
  /** The template the operation was started from (spec redesign-b B14); `null` — none. */
  template: QuickTemplatePick | null
  /** v3.4: planned, in transit or a refund awaited; absent or `null` — an ordinary operation. */
  expected?: QuickExpected | null
  /** v3.5 (ADR 07): «Деловая» and what an income is; absent — the account decides, the income unsorted. */
  tax?: TxTax | null
}

export type QuickField =
  | 'amount'
  | 'charged'
  | 'storeId'
  | 'toStoreId'
  | 'toAmount'
  | 'toParts'
  | 'category'
  | 'timestamp'
  | 'period'
  | 'spread'
  | 'items'

/** Only an income and an expense have a period (B4). */
export const hasPeriod = (kind: QuickKind) => kind === 'payment' || kind === 'topup'

export function emptyQuickForm(kind: QuickKind = 'payment', storeId = ''): QuickFormState {
  return {
    kind,
    storeId,
    toStoreId: '',
    toContactId: '',
    fromContactId: '',
    amount: '',
    amountFromItems: false,
    toAmount: '',
    categories: [],
    timestamp: '',
    contactId: '',
    note: '',
    assetCode: '',
    toAssetCode: '',
    priceCode: '',
    charged: '',
    chargedOwn: false,
    chargedCode: '',
    items: [],
    itemsDiscount: '',
    itemsDiscountPct: false,
    paidFirst: false,
    rate: '',
    toParts: [],
    period: null,
    periodOwn: false,
    spread: null,
    template: null,
  }
}

/** The two assets of an exchange, as far as they are known. */
export interface QuickAssets {
  asset: AssetRef | null
  toAsset: AssetRef | null
}

/** The wallet that names the asset of the operation: a transfer from a contact is written in the destination's. */
export function quickAssetStoreId(form: QuickFormState): string {
  return form.kind === 'transfer' && form.fromContactId ? form.toStoreId : form.storeId
}

/** The currency the amount was typed in, or blank for the wallet's own asset; it belongs to `quickAssetStoreId`. */
export function quickAssetCode(form: QuickFormState): string {
  return form.kind === 'transfer' && form.fromContactId ? form.toAssetCode : form.assetCode
}

/** The currency received on a transfer's or an exchange's destination wallet, blank for its own asset. */
export function quickToAssetCode(form: QuickFormState): string {
  return isTwoWalletKind(form.kind) ? form.toAssetCode : ''
}

/** What a field lacks, by the rules of the kind (rule 13: said under the field on save). */
export function quickErrors(form: QuickFormState, assets: QuickAssets | null = null): Record<QuickField, FieldError> {
  const twoWallets = isTwoWalletKind(form.kind)
  const transfer = form.kind === 'transfer'
  let toStoreId: FieldError = null
  if (twoWallets && !(transfer && form.toContactId)) {
    toStoreId = required(form.toStoreId, 'pickStore')
    if (!toStoreId && form.toStoreId === form.storeId) toStoreId = required(null, 'pickOtherWallet')
    // An exchange of a currency for itself is a transfer: the core refuses it.
    if (!toStoreId && form.kind === 'convert' && assets?.asset && assets.toAsset) {
      if (assetKey(assets.asset) === assetKey(assets.toAsset)) toStoreId = required(null, 'sameCurrency')
    }
  }
  return {
    // The board's own words under the hero (531451): «Введите сумму», then the number's rules.
    amount: form.paidFirst ? null : (required(form.amount, 'enterAmount') ?? positiveAmount(form.amount)),
    charged: isForeignPayment(form) ? (required(form.charged, 'enterCharged') ?? positiveAmount(form.charged)) : null,
    storeId: transfer && form.fromContactId ? null : required(form.storeId, 'pickStore'),
    toStoreId,
    toAmount: form.kind === 'convert' ? positiveAmount(form.toAmount) : null,
    // The rows say their own messages (`ExchangeParts`); this one only marks the form as not ready.
    toParts:
      form.kind === 'convert' && !partsValid(partErrors(form, form.toParts)) ? required(null, 'exchangeParts') : null,
    category: twoWallets ? null : required(form.categories.length ? 'picked' : '', 'pickCategory'),
    timestamp: dateBoundsError(form.timestamp),
    period: periodError(form),
    spread: spreadError(form, assets?.asset?.symbol ?? ''),
    items: itemsError(form),
  }
}

/** A period the core would refuse (P2): only a custom range can be one, the pickers build normal forms (B5). */
function periodError(form: QuickFormState): FieldError {
  const problem = hasPeriod(form.kind) && form.period ? periodProblem(form.period) : null
  return problem ? i18n.global.t(`period.error.${problem}`, { max: MAX_PERIOD_DAYS }) : null
}

/** A spread the core would refuse (P5, P6): manual shares that do not add up to the amount, or shares of other months. */
function spreadError(form: QuickFormState, currency: string): FieldError {
  const problem = hasPeriod(form.kind) ? spreadProblem(paidAmount(form), form.period, form.spread) : null
  return problem ? spreadMessage(problem, paidAmount(form), form.spread?.shares ?? [], currency, i18n.global.t) : null
}

/** The period fields of the input: the chosen period, or «really none» for a new one whose period was removed (D3). */
function periodInput(form: QuickFormState): Pick<TxCommonInput, 'period' | 'spread' | 'no_period_rule'> {
  if (!hasPeriod(form.kind)) return {}
  if (form.period)
    return form.spread && spansMonths(form.period)
      ? { period: form.period, spread: form.spread }
      : { period: form.period }
  return form.periodOwn ? { no_period_rule: true } : {}
}

/** A series keeps the kind, the wallets, the category, the counterparty and the date; the amount and tags start blank. */
export function nextInSeries(form: QuickFormState): QuickFormState {
  return {
    ...leavePaidFirst(form),
    amount: '',
    amountFromItems: false,
    charged: '',
    chargedOwn: false,
    items: [],
    itemsDiscount: '',
    itemsDiscountPct: false,
    toAmount: '',
    toParts: form.toParts.map((part) => ({ ...part, amount: '' })),
  }
}

/** A transfer's side: a contact when one is picked, else the wallet. */
function transferSide(contactId: string, storeId: string): AccountRef {
  return contactId ? { contact: { contact_id: contactId, account_id: null } } : { store: storeId }
}

/** The two sides of a quick transfer, as the backend takes them (a contact where one is picked). */
export function quickTransferSides(form: QuickFormState): { from: AccountRef; to: AccountRef } {
  return { from: transferSide(form.fromContactId, form.storeId), to: transferSide(form.toContactId, form.toStoreId) }
}

/** The backend input of the form; `asset` is the wallet's own (see `use-quick-asset`), `toAsset` the destination wallet's (an exchange). */
export function quickFormToInput(
  form: QuickFormState,
  asset: AssetRef,
  toAsset: AssetRef | null = null,
): TransactionInput {
  const receipt = foreignReceipt(form)
  const common: TxCommonInput = {
    // The field shows minutes; left on the current minute, the exact moment is saved, so an operation added now
    // stands above one added earlier within the same minute (owner, 29.11).
    timestamp: keepOriginalMoment(form.timestamp, new Date().toISOString()),
    comment: form.note.trim(),
    categories: isTwoWalletKind(form.kind) ? [] : [...form.categories],
    flow_id: null,
    contact_id: form.contactId || null,
    price_usd: null,
    fx_override: null,
    price: null,
    price_currency: null,
    ...periodInput(form),
    ...(form.tax && hasPeriod(form.kind) ? { tax: form.tax } : {}),
    ...(receipt ? { receipt } : {}),
    ...(itemsInput(form).length ? { items: itemsInput(form) } : {}),
    ...itemsDiscountInput(form),
  }
  const ident = identOf(asset)
  const amount = paidAmount(form).trim()
  const details: KindDetails = { cash_breakdown: null, unit_price: null, network: null, tx_hash: null }
  if (form.kind === 'convert') {
    return {
      type: 'convert',
      common,
      from: { account: { store: form.storeId }, asset: ident, amount },
      to: {
        account: { store: form.toStoreId },
        asset: identOf(toAsset ?? asset),
        amount: form.toAmount.trim(),
      },
      fee: null,
      rate_override: form.rate.trim() || null,
      to_parts: partsInput(form.toStoreId, form.toAmount, form.toParts),
    }
  }
  if (form.kind === 'transfer') {
    return {
      type: 'transfer',
      common,
      fee: null,
      ...quickTransferSides(form),
      asset: ident,
      amount,
      network: null,
      tx_hash: null,
      debt: null,
    }
  }
  if (form.kind === 'topup') {
    return { type: 'topup', common, fee: null, store_id: form.storeId, asset: ident, amount, from: null, details }
  }
  return { type: 'payment', common, fee: null, store_id: form.storeId, asset: ident, amount, to: null, details }
}
