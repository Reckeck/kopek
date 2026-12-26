import { computed, ref, type Ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { followWallet, keepsPick, pickDropped, pickedCode, pickRefused } from '../lib/quick-pick'
import type { QuickFormState } from '../lib/quick-form'
import { useQuickAsset } from './use-quick-asset'
import { useWalletCurrencies } from './use-wallet-currencies'

/**
 * A currency the user picked by hand stays when the account changes: it moves to where the new account takes it
 * (`followWallet`), and an account that cannot hold it keeps it with `refused` (a hint under the amount) instead of
 * silently switching to its own. `picked` is the code to show balances in.
 */
export function useQuickPick(form: Ref<QuickFormState>) {
  const wallet = useWalletCurrencies(() => form.value.storeId)
  const own = useQuickAsset(() => form.value.storeId)
  const ownSymbol = computed(() => own.value?.symbol ?? '')
  const ready = computed(() => Boolean(wallet.store.value && ownSymbol.value))
  const { t } = useI18n()
  const dropped = ref('')
  // The pick of the account it was made on: another watcher may clear a crypto price on cash before this one sees it.
  let lastPick = { code: '', storeId: '' }
  watch(
    () => pickedCode(form.value),
    (code) => {
      if (code) {
        dropped.value = ''
        lastPick = { code, storeId: form.value.storeId }
      } else if (lastPick.storeId === form.value.storeId) lastPick = { code: '', storeId: '' }
    },
  )
  watch([() => form.value.storeId, () => wallet.store.value?.id, () => wallet.picks.value, ownSymbol], () => {
    const store = wallet.store.value
    if (!store || !ready.value || store.id !== form.value.storeId) return
    const code = pickedCode(form.value) || (lastPick.storeId !== store.id ? lastPick.code : '')
    dropped.value = pickDropped({ ...form.value, priceCode: code, assetCode: '' }, store, ownSymbol.value) ? code : ''
    const next = followWallet(form.value, { store, picks: wallet.picks.value }, ownSymbol.value)
    if (next.assetCode !== form.value.assetCode) form.value.assetCode = next.assetCode
    if (next.priceCode !== form.value.priceCode) form.value.priceCode = next.priceCode
  })
  const refused = computed(() => {
    const store = wallet.store.value
    return ready.value && store ? pickRefused(form.value, store, ownSymbol.value) : false
  })
  const picked = computed(() => (keepsPick(form.value.kind) ? pickedCode(form.value) : ''))
  const hint = computed(() =>
    refused.value
      ? t('quickAdd.pickRefused', { code: picked.value })
      : dropped.value
        ? t('quickAdd.priceDropped', { code: dropped.value })
        : undefined,
  )
  return { hint, picked }
}
