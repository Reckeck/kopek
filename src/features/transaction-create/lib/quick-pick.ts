import { isFiatCode } from '@/shared/lib/format'

import { admitsCurrency } from './quick-currency'
import type { QuickFormState } from './quick-form'

type PickForm = Pick<QuickFormState, 'kind' | 'assetCode' | 'priceCode'>
type PickWallet = { store: Pick<Store, 'kind' | 'binding'>; picks: boolean }
export interface PickCodes {
  assetCode: string
  priceCode: string
}

/** A hand-picked currency follows the account only on a payment and a top-up; the sides of an exchange have their own. */
export const keepsPick = (kind: QuickFormState['kind']): boolean => kind === 'payment' || kind === 'topup'

/** The currency the user picked for the amount: the price of a payment abroad or the code written on a cash/bank account. */
export const pickedCode = (form: Pick<QuickFormState, 'assetCode' | 'priceCode'>): string =>
  (form.priceCode || form.assetCode).toUpperCase()

/**
 * Where a picked currency lives on the new account: a card or another bound account takes it as the price of a payment
 * abroad, cash and an unbound bank account hold any fiat, so it is the currency they are written in. An account that
 * cannot take it keeps the pick as it is (the hint says so, `pickRefused`): nothing is switched silently.
 */
export function followWallet(form: PickForm, wallet: PickWallet, ownSymbol: string): PickCodes {
  const same = { assetCode: form.assetCode, priceCode: form.priceCode }
  const picked = pickedCode(form)
  if (!picked || !keepsPick(form.kind)) return same
  if (picked === ownSymbol.toUpperCase()) return { assetCode: '', priceCode: '' }
  if (form.kind === 'payment' && wallet.store.kind === 'cash' && !isFiatCode(picked))
    return { assetCode: '', priceCode: '' }
  const abroad = form.kind === 'payment' && wallet.store.kind !== 'cash'
  if (abroad && !wallet.picks) return { assetCode: '', priceCode: picked.toLowerCase() }
  if (abroad && form.priceCode) return same
  return isFiatCode(picked) ? { assetCode: picked, priceCode: '' } : same
}

export function pickDropped(form: PickForm, store: Pick<Store, 'kind'>, ownSymbol: string): boolean {
  const picked = pickedCode(form)
  return (
    Boolean(picked) &&
    form.kind === 'payment' &&
    store.kind === 'cash' &&
    !isFiatCode(picked) &&
    picked !== ownSymbol.toUpperCase()
  )
}

/** Whether the account cannot hold the picked currency: a top-up on a bound account, anything but fiat on cash. */
export function pickRefused(form: PickForm, store: Pick<Store, 'kind' | 'binding'>, ownSymbol: string): boolean {
  const picked = pickedCode(form)
  if (!picked || !keepsPick(form.kind) || picked === ownSymbol.toUpperCase()) return false
  if (form.kind === 'payment' && store.kind !== 'cash') return false
  return !admitsCurrency(store, picked)
}
