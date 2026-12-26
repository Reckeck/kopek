import { type InjectionKey, type Ref, computed, watch } from 'vue'

import { useDayRates, useMarketRate } from '@/entities/currency'
import { useStoreTree } from '@/shared/api/queries'
import { isFiatCode } from '@/shared/lib/format'

import { foreignSpendOf, proposeCharge } from '../lib/foreign-charge'
import { isForeignPayment } from '../lib/foreign-charge'
import type { QuickFormState } from '../lib/quick-form'
import { currencyChips } from '../lib/quick-currency'
import { keepsPick } from '../lib/quick-pick'
import { useAmountCurrency } from './use-amount-currency'
import { useQuickItems } from './use-quick-items'
import { useWalletCurrencies } from './use-wallet-currencies'

/**
 * Entering a payment by its price in another currency (card-fx D2–D4). The amount's currency segment offers the
 * account's own asset, then every other currency; a foreign one makes the amount the price and shows «Списано», which
 * is proposed from the market rate of the operation's day and the card's fee until the user types it. The account's
 * `foreign_spend.currency` opens the amount in that currency. The state lives in the form; this keeps it consistent.
 * `baseAsset` is what the operation is written in while nothing is chosen (an edit's own asset).
 */
export function useQuickForeign(form: Ref<QuickFormState>, baseAsset: () => AssetRef | null) {
  const tree = useStoreTree()
  const wallet = useWalletCurrencies(() => form.value.storeId)
  const foreignSpend = computed(() => foreignSpendOf(tree.data.value, form.value.storeId))
  const ownSymbol = computed(() => baseAsset()?.symbol ?? '')
  // What the account itself takes (cash and an unbound bank account: any fiat it holds, picked on the segment).
  const own = useAmountCurrency(
    () => form.value.storeId,
    computed({ get: () => form.value.assetCode, set: (code: string) => (form.value.assetCode = code) }),
    ownSymbol,
    () => keepsPick(form.value.kind),
  )

  /** The amount's currency may be a foreign one: any payment but one from cash, which pays from a pocket. */
  const offered = computed(
    () =>
      form.value.kind === 'payment' &&
      Boolean(wallet.kind.value) &&
      wallet.kind.value !== 'cash' &&
      ownSymbol.value !== '',
  )
  const ownCodes = computed(() => (own.shown.value ? own.codes.value : [ownSymbol.value.toUpperCase()]))
  const foreign = computed(() => isForeignPayment(form.value))

  /** The amount's currency: the price's, or one of the account's own (today's meaning: it pays from that pocket). */
  const amountCode = computed({
    get: () =>
      form.value.priceCode ? form.value.priceCode.toUpperCase() : own.shown.value ? own.picked.value : ownSymbol.value,
    set: (code: string) => {
      if (!ownCodes.value.includes(code.toUpperCase())) {
        form.value.priceCode = code.toLowerCase()
        return
      }
      form.value.priceCode = ''
      if (own.shown.value) own.picked.value = code
    },
  })

  /** The asset the charge is in: the account's main one, or another it holds (`chargedCode`). */
  const chargeAsset = computed<AssetRef | null>(() => {
    if (!foreign.value || !form.value.chargedCode) return null
    return (
      wallet.assets.value.find((asset) => asset.symbol.toUpperCase() === form.value.chargedCode.toUpperCase()) ?? null
    )
  })
  const chargeSymbol = computed(() => chargeAsset.value?.symbol ?? ownSymbol.value)
  const chargeCode = computed({
    get: () => chargeSymbol.value.toUpperCase(),
    set: (code: string) => {
      form.value.chargedCode = code.toUpperCase() === ownSymbol.value.toUpperCase() ? '' : code.toUpperCase()
    },
  })
  const chargeCodes = computed(() => currencyChips(ownSymbol.value, wallet.held.value))

  const rate = useMarketRate(
    () => (foreign.value ? form.value.priceCode : ''),
    () => chargeSymbol.value.toLowerCase(),
    () => form.value.timestamp,
    { strict: true },
  )
  const proposal = computed(() =>
    foreign.value
      ? proposeCharge(form.value.amount, rate.value, foreignSpend.value?.fee_percent, chargeAsset.value ?? baseAsset())
      : null,
  )

  // «Списано» follows the price, the day and the account until the user types it. An operation opened with a charge
  // keeps it until one of those changes (an estimate is not redone only because a rate arrived).
  const inputs = computed(() =>
    [form.value.amount, form.value.priceCode, form.value.timestamp, form.value.storeId, form.value.chargedCode].join(
      '|',
    ),
  )
  let seen = inputs.value
  let following = !form.value.charged
  watch(
    form,
    () => {
      seen = inputs.value
      following = !form.value.charged
    },
    { flush: 'sync' },
  )
  watch(inputs, (next) => {
    if (next !== seen) following = true
    seen = next
  })
  watch(
    proposal,
    (value) => {
      if (!foreign.value || form.value.chargedOwn) return
      if (following || !form.value.charged) form.value.charged = value ?? ''
    },
    { immediate: true },
  )

  // A new payment on an account paid abroad opens in that currency; a payment typed already keeps its own.
  function openInDefault() {
    const current = form.value
    if (current.kind === 'payment' && current.amount === '' && current.priceCode === '')
      current.priceCode = foreignSpend.value?.currency?.toLowerCase() ?? ''
  }
  watch([form, () => form.value.storeId, () => foreignSpend.value?.currency], openInDefault, { immediate: true })
  watch(
    () => form.value.storeId,
    () => (form.value.chargedCode = ''),
  )
  // The price in the account's own asset is no price; a currency the account cannot go abroad in is dropped.
  watch([() => form.value.priceCode, ownSymbol, offered, () => wallet.kind.value], () => {
    const { priceCode } = form.value
    if (!priceCode) return
    if (priceCode.toUpperCase() === ownSymbol.value.toUpperCase()) form.value.priceCode = ''
    else if (ownSymbol.value && wallet.kind.value && !offered.value) {
      // Cash pays from a pocket: the price in a fiat becomes the currency it is written in (the pick stays).
      if (wallet.picks.value && isFiatCode(priceCode)) form.value.assetCode = priceCode.toUpperCase()
      form.value.priceCode = ''
    }
  })

  // The rate of the operation's own day: asked once per day and currency, after the user stops typing.
  useDayRates(() =>
    foreign.value ? { currencies: [form.value.priceCode, chargeSymbol.value], moment: form.value.timestamp } : null,
  )

  const items = useQuickItems(form, {
    offered,
    ownCodes,
    ownCode: computed(() => (own.shown.value ? own.picked.value : ownSymbol.value)),
  })

  return {
    items,
    offered,
    foreign,
    amountCode,
    amountPreferred: ownCodes,
    chargeAsset,
    chargeCode,
    chargeCodes,
    proposal,
    rate,
    feePercent: computed(() => foreignSpend.value?.fee_percent ?? null),
  }
}

export type QuickForeign = ReturnType<typeof useQuickForeign>

/** The dialog owns the one `useQuickForeign`; the form it shows reads it. */
export const QUICK_FOREIGN: InjectionKey<QuickForeign> = Symbol('quick-foreign')
