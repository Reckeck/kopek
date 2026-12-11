/**
 * «Прикрепить покупку» of an operation the crypto module read (card-fx D12, D18): what was bought for the coins that left.
 * The operation itself is never edited; the purchase and its category lie over it.
 * - `CryptoPurchaseHost`: the form, one per screen; `useCryptoPurchaseActions` opens it from a card or a row's menu.
 * - `purchaseOffer`: which of the actions an operation takes.
 */
export { default as CryptoPurchaseHost } from './ui/CryptoPurchaseHost.vue'
export { useCryptoPurchaseActions } from './model/use-purchase-actions'
export { type PurchaseOffer, purchaseOffer } from './lib/purchase-offer'
