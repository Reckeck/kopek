import { type ComputedRef, type Ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'

import type { QuickFormState } from '../lib/quick-form'
import { type TransferCurrencySide, transferCurrencyChoice } from '../lib/transfer-currency'
import type { useAmountCurrency } from './use-amount-currency'

type WalletCurrency = ReturnType<typeof useAmountCurrency>

/**
 * The currency button in a transfer's amount (Q105, in place of the chips under «Откуда» and «Куда»): what the source
 * holds and the destination takes, the rest disabled with the reason. A pick is written to each side that chooses
 * its currency, so two wallets in one currency stay a transfer; sides in different currencies are an exchange.
 */
export function useTransferCurrency(
  form: Ref<QuickFormState>,
  sides: { gave: WalletCurrency; got: WalletCurrency },
  assets: { gave: ComputedRef<AssetRef | null>; got: ComputedRef<AssetRef | null> },
) {
  const { t } = useI18n()
  const side = (contact: string, wallet: WalletCurrency, asset: AssetRef | null): TransferCurrencySide => {
    if (wallet.shown.value && !contact) return { kind: 'any', codes: wallet.codes.value }
    // A person, or a side not picked yet (or still loading), restricts nothing.
    if (contact || !asset) return { kind: 'contact' }
    return { kind: 'fixed', code: asset.symbol }
  }
  const from = computed(() => side(form.value.fromContactId, sides.gave, assets.gave.value))
  const to = computed(() => side(form.value.toContactId, sides.got, assets.got.value))
  const choice = computed(() => transferCurrencyChoice(from.value, to.value))

  const reasons = computed(() => {
    const takes = to.value.kind === 'fixed' ? to.value.code.toUpperCase() : ''
    return Object.fromEntries(
      Object.entries(choice.value.unavailable).map(([code, block]) => [
        code,
        block === 'from'
          ? t('quickAdd.transferCurrency.notInSource')
          : t('quickAdd.transferCurrency.onlyInTarget', { code: takes }),
      ]),
    )
  })

  /** The source's currency, or the destination's when a person gives the money. */
  const code = computed({
    get: () => {
      if (!form.value.fromContactId)
        return sides.gave.shown.value ? sides.gave.picked.value : (assets.gave.value?.symbol ?? '')
      return sides.got.shown.value ? sides.got.picked.value : (assets.got.value?.symbol ?? '')
    },
    set: (next: string) => {
      if (!form.value.fromContactId && sides.gave.shown.value) sides.gave.picked.value = next
      if (!form.value.toContactId && sides.got.shown.value) sides.got.picked.value = next
    },
  })
  /** Nothing to choose: two bound cards, or a bound card giving to a person. */
  const fixed = computed(() => from.value.kind !== 'any' && to.value.kind !== 'any')

  return {
    code,
    fixed,
    only: computed(() => choice.value.only),
    preferred: computed(() => choice.value.preferred),
    reasons,
  }
}
