import type { QuickAddRequest } from '@/shared/lib/quick-add'
import { body, txKind, txMeta } from '@/shared/lib/transactions'

import { storedParts } from './exchange-parts'
import { QUICK_KINDS, type QuickKind } from './quick-form'

/** A side the quick form can name: a wallet, or a contact without a chosen account of theirs. */
type QuickSide = { storeId: string; contactId: string } | null

function quickSide(side: AccountRef | null): QuickSide {
  if (!side) return null
  if ('store' in side) return { storeId: side.store, contactId: '' }
  if ('contact' in side && side.contact.account_id === null) return { storeId: '', contactId: side.contact.contact_id }
  return null
}

/** The far side of an income or a spending as the form's «Кому / От кого» text: none, or free text only. */
function payeeOf(side: AccountRef | null): string | null {
  if (!side) return ''
  return 'raw' in side ? side.raw : null
}

const feeOf = (fee: Fee | null, symbol: string): string | null => {
  if (!fee || Number(fee.amount) === 0) return ''
  return fee.asset.symbol === symbol ? fee.amount : null
}

/**
 * What the quick form would start on to write this operation again: the kind, wallets, sums,
 * category, counterparty, note and rare fields. `null` when the form cannot say it (a trade,
 * DeFi, a correction, an income in parts, a cash breakdown, a contact's own account, a fee in
 * another asset): editing it there would lose what it has no field for.
 */
export function txQuickRequest(tx: Transaction): QuickAddRequest | null {
  const kind = txKind(tx)
  if (!QUICK_KINDS.includes(kind as QuickKind)) return null
  const meta = txMeta(tx)
  const common: QuickAddRequest = {
    kind,
    categories: [...meta.categories],
    note: meta.comment,
    contactId: meta.contact_id ?? '',
  }
  switch (kind) {
    case 'payment':
    case 'topup': {
      const record = kind === 'payment' ? body(tx, 'payment') : body(tx, 'topup')
      const far = 'to' in record ? record.to : record.from
      const payee = payeeOf(far)
      const fee = feeOf(record.fee, record.asset.symbol)
      const topup = kind === 'topup' ? body(tx, 'topup') : null
      const split = Boolean(topup?.parts?.length || topup?.distribution?.length)
      if (payee === null || fee === null || split || record.details.cash_breakdown || record.details.unit_price)
        return null
      return {
        ...common,
        storeId: record.store_id,
        amount: record.amount,
        asset: record.asset,
        payee,
        fee,
        network: record.details.network ?? '',
        txHash: record.details.tx_hash ?? '',
        period: meta.period ?? null,
        spread: meta.spread ?? null,
        tax: meta.tax ?? null,
        receipt: meta.receipt ?? null,
        items: meta.items ?? [],
        itemsDiscount: meta.items_discount ?? null,
      }
    }
    case 'transfer': {
      const record = body(tx, 'transfer')
      const from = quickSide(record.from)
      const to = quickSide(record.to)
      const fee = feeOf(record.fee, record.asset.symbol)
      if (!from || !to || fee === null || (from.contactId && to.contactId)) return null
      return {
        ...common,
        categories: [],
        storeId: from.storeId || undefined,
        toStoreId: to.storeId || undefined,
        fromContactId: from.contactId,
        toContactId: to.contactId,
        amount: record.amount,
        asset: record.asset,
        fee,
        network: record.network ?? '',
        txHash: record.tx_hash ?? '',
        asDebt: record.debt !== null,
      }
    }
    default: {
      const record = body(tx, 'convert')
      const fee = feeOf(record.fee, record.from.asset.symbol)
      if (!('store' in record.from.account) || !('store' in record.to.account) || fee === null) return null
      if (record.from.asset.symbol === record.to.asset.symbol) return null
      return {
        ...common,
        categories: [],
        storeId: record.from.account.store,
        toStoreId: record.to.account.store,
        amount: record.from.amount,
        toAmount: record.to.amount,
        asset: record.from.asset,
        toAsset: record.to.asset,
        fee,
        // Q81: the own rate travels with an edit and a repeat; the market one was never stored.
        rate: record.rate_override ?? '',
        // Q125: the other receiving wallets travel with an edit and a repeat.
        toParts: storedParts(record),
      }
    }
  }
}

/** Imported records keep the sums their source gave (board 371987): only the user's own ones are edited here. */
const importedOrigin = (tx: Transaction) => {
  const origin = txMeta(tx).origin
  return typeof origin === 'object' && 'import' in origin
}

/** «Изменить» of the card (board 466664): the form filled with the operation, saving replaces it. */
export function txEditRequest(tx: Transaction): QuickAddRequest | null {
  if (importedOrigin(tx)) return null
  const request = txQuickRequest(tx)
  return request ? { ...request, edit: tx, timestamp: txMeta(tx).timestamp } : null
}

/** A currency the quick form picks by its code (cash, an unbound bank account): fiat only; a coin is its wallet's. */
const fiatCode = (asset: AssetRef | undefined) => (asset?.chain === 'fiat' ? asset.symbol.toUpperCase() : '')

/**
 * The tax side a repeat takes (ADR 07): «Деловая», the income kind and «К вычету» are the operation's nature and repeat;
 * the document and a tax payment's period are this one's own and do not.
 */
export function repeatedTax(tax: TxTax | null | undefined): TxTax | null {
  if (!tax) return null
  const { document_id: _document, payment: _payment, ...nature } = tax
  return Object.values(nature).some((value) => value !== undefined && value !== null) ? nature : null
}

/**
 * «Повторить» of the card: the same operation again — its date, wallets and assets included — in the operation's own
 * currency (Q72: a payment in baht repeats in baht, not in the wallet's default).
 */
export function txRepeatRequest(tx: Transaction): QuickAddRequest | null {
  const request = txQuickRequest(tx)
  if (!request) return null
  // A repeat is a new operation on its own date: its period comes from the rule again, not from the old one.
  const { asset, toAsset, period: _period, spread: _spread, tax, ...again } = request
  // Everything of the operation (owner, 29.11: «бери все данные», the date too): wallets, contact, category, note,
  // fee, payee, amount, its own assets and its moment; the form lets the date be changed before saving.
  const twoWallets = request.kind === 'transfer' || request.kind === 'convert'
  return {
    ...again,
    repeat: true,
    tax: repeatedTax(tax),
    timestamp: txMeta(tx).timestamp,
    asset,
    toAsset: twoWallets ? (toAsset ?? asset) : undefined,
    assetCode: fiatCode(asset),
    toAssetCode: twoWallets ? fiatCode(toAsset ?? asset) : '',
  }
}

/**
 * The form's input as an edit of `base`: the minute left as it was keeps its seconds, and what the
 * form has no field for (an income's month, a debt's settling kind) stays as stored; the period and its spread are the
 * form's own «За что» (the form drops the spread when the period changes, P8) and an exchange's rate its own field (Q81).
 */
export function editedInput(input: TransactionInput, base: Transaction): TransactionInput {
  const meta = txMeta(base)
  const common: TxCommonInput = {
    ...input.common,
    timestamp: keptMoment(input.common.timestamp, meta.timestamp),
    flow_id: meta.flow_id,
  }
  delete common.no_period_rule
  if (input.type === 'payment' && 'payment' in base)
    return {
      ...input,
      common,
      details: { ...base.payment.details, network: input.details.network, tx_hash: input.details.tx_hash },
    }
  if (input.type === 'topup' && 'topup' in base)
    return {
      ...input,
      common,
      details: { ...base.topup.details, network: input.details.network, tx_hash: input.details.tx_hash },
    }
  if (input.type === 'transfer' && 'transfer' in base && input.debt && base.transfer.debt)
    return { ...input, common, debt: base.transfer.debt }
  return { ...input, common }
}

/** The form saves whole minutes: the same minute as the stored one means the field was left alone. */
function keptMoment(saved: string | null, original: string): string | null {
  if (!saved) return saved
  const minute = (stamp: string) => Math.floor(new Date(stamp).getTime() / 60_000)
  return minute(saved) === minute(original) ? original : saved
}
