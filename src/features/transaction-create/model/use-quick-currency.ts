import { computed } from 'vue'
import type { Ref } from 'vue'

import {
  isTwoWalletKind,
  quickAssetCode,
  quickAssetStoreId,
  quickToAssetCode,
  type QuickFormState,
} from '../lib/quick-form'
import { useAmountCurrency } from './use-amount-currency'
import { useQuickAsset } from './use-quick-asset'
import { useTransferCurrency } from './use-transfer-currency'

/**
 * The assets and currencies of the quick form: what each wallet holds, the currency the amount is typed in (Q98, Q105)
 * and the transfer's currency rules. Cash and an unbound bank account hold any fiat (Q3, Q71): their currency is picked
 * with the button in the amount field; a bound card keeps its one currency static. A currency belongs to the wallet it
 * was chosen on.
 */
export function useQuickCurrency(form: Ref<QuickFormState>) {
  const gaveAsset = useQuickAsset(
    () => form.value.storeId,
    () => form.value.assetCode,
  )
  const gotAsset = useQuickAsset(
    () => form.value.toStoreId,
    () => quickToAssetCode(form.value),
  )
  const amountAsset = useQuickAsset(
    () => quickAssetStoreId(form.value),
    () => quickAssetCode(form.value),
  )
  const code = (field: 'assetCode' | 'toAssetCode') =>
    computed({ get: () => form.value[field], set: (value: string) => (form.value[field] = value) })
  const gaveCurrency = useAmountCurrency(() => form.value.storeId, code('assetCode'))
  const gotCurrencyChips = useAmountCurrency(() => form.value.toStoreId, code('toAssetCode'))
  const amountCurrency = computed(() =>
    form.value.kind === 'transfer' && form.value.fromContactId ? gotCurrencyChips : gaveCurrency,
  )
  const transferCurrency = useTransferCurrency(
    form,
    { gave: gaveCurrency, got: gotCurrencyChips },
    { gave: gaveAsset, got: gotAsset },
  )
  const transfer = computed(() => isTwoWalletKind(form.value.kind))
  const picksAmountCurrency = computed(() =>
    transfer.value ? !transferCurrency.fixed.value : amountCurrency.value.shown.value,
  )
  const amountCode = computed({
    get: () => {
      if (transfer.value) return transferCurrency.code.value
      return picksAmountCurrency.value ? amountCurrency.value.picked.value : (amountAsset.value?.symbol ?? '')
    },
    set: (value: string) => {
      if (transfer.value) transferCurrency.code.value = value
      else if (picksAmountCurrency.value) amountCurrency.value.picked.value = value
    },
  })
  return {
    gaveAsset,
    gotAsset,
    gaveCurrency,
    gotCurrencyChips,
    amountCurrency,
    transferCurrency,
    transfer,
    picksAmountCurrency,
    amountCode,
  }
}
