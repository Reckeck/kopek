import { computed } from 'vue'
import type { Ref } from 'vue'

import {
  isTwoWalletKind,
  quickAssetCode,
  quickAssetStoreId,
  quickToAssetCode,
  type QuickFormState,
} from '../lib/quick-form'
import { keepsPick } from '../lib/quick-pick'
import { useAmountCurrency } from './use-amount-currency'
import type { QuickForeign } from './use-quick-foreign'
import { useQuickAsset } from './use-quick-asset'
import { useTransferCurrency } from './use-transfer-currency'

/**
 * The assets and currencies of the quick form: what each wallet holds, the currency the amount is typed in (Q98, Q105)
 * and the transfer's currency rules. Cash and an unbound bank account hold any fiat (Q3, Q71): their currency is picked
 * with the button in the amount field; a bound card keeps its one currency static. A currency belongs to the wallet it
 * was chosen on. A payment on any other account may be entered by its price in another currency (`foreign`, card-fx D2):
 * the segment then offers the account's own asset first and every other currency after it.
 */
export function useQuickCurrency(form: Ref<QuickFormState>, foreign?: QuickForeign) {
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
  const gaveCurrency = useAmountCurrency(
    () => form.value.storeId,
    code('assetCode'),
    undefined,
    () => keepsPick(form.value.kind),
  )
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
  const abroad = computed(() => !transfer.value && Boolean(foreign?.offered.value))
  const picksAmountCurrency = computed(() =>
    transfer.value ? !transferCurrency.fixed.value : abroad.value || amountCurrency.value.shown.value,
  )
  const amountCode = computed({
    get: () => {
      if (transfer.value) return transferCurrency.code.value
      if (abroad.value && foreign) return foreign.amountCode.value
      return picksAmountCurrency.value ? amountCurrency.value.picked.value : (amountAsset.value?.symbol ?? '')
    },
    set: (value: string) => {
      if (transfer.value) transferCurrency.code.value = value
      else if (abroad.value && foreign) foreign.amountCode.value = value
      else if (picksAmountCurrency.value) amountCurrency.value.picked.value = value
    },
  })
  /** The codes the amount's currency list offers first. */
  const amountPreferred = computed(() => {
    if (transfer.value) return transferCurrency.preferred.value
    return abroad.value && foreign ? foreign.amountPreferred.value : amountCurrency.value.codes.value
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
    amountPreferred,
    abroad,
  }
}
