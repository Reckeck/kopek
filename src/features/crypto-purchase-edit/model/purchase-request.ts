import { ref, shallowRef } from 'vue'

/** The operation whose purchase the form edits; one form per screen (`CryptoPurchaseHost`), opened from anywhere on it. */
export const purchaseDetail = shallowRef<CryptoOperationDetail | null>(null)
export const purchaseFormOpen = ref(false)
