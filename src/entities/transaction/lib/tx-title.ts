import { useI18n } from 'vue-i18n'

import { accountContactId, txIsMove, txKind, txMeta, txPair, txPrincipalLegs, txSides } from '@/shared/lib/transactions'
import { useTxContext } from '@/shared/lib/tx-context'

/** What a row and its card are called, and the category the title already names (its badge is not repeated). */
export interface TxTitle {
  text: string
  category: string | null
  /** The person or the category the title names: a row links it (LINKS-AUDIT §4); none for a kind or a far side. */
  target?: EntityRef
}

export interface TxTitleNames {
  categoryName: (key: string) => string
  /** Every category of the operation in one line: «Продукты › Вода, Хлеб». */
  categoriesName: (keys: readonly string[]) => string
  contactName: (id: string) => string
  sideLabel: (side: AccountRef | null) => string
  /** `Transfer`, `Correction`: the kind's noun. */
  kindNoun: (kind: TxKind) => string
  /** «Обмен на USDT»: an exchange named by what it brought (boards 438602, 437738). */
  exchangeTo: (symbol: string) => string
}

/** Kinds whose instrument says more than the kind's name («BTCUSDT» of a futures deal). */
const BY_ASSET: TxKind[] = ['trade_spot', 'trade_futures', 'defi']

/**
 * By meaning, not by currency: «Обмен на USDT» for an exchange, `Transfer` for one asset moved,
 * else who (`Mom`) or what for (`Salary`), else the far side (`Pyaterochka`). The currency
 * stays with the sum.
 */
export function txTitle(tx: Transaction, names: TxTitleNames): TxTitle {
  const kind = txKind(tx)
  const pair = txPair(tx)
  if (pair) return { text: names.exchangeTo(pair.into.symbol), category: null }
  if (txIsMove(tx)) return { text: names.kindNoun('transfer'), category: null }
  const meta = txMeta(tx)
  const { from, to } = txSides(tx)
  const contact = meta.contact_id || accountContactId(from) || accountContactId(to)
  if (contact) return { text: names.contactName(contact), category: null, target: { kind: 'contact', id: contact } }
  const category = meta.categories[0]
  if (category)
    return { text: names.categoriesName(meta.categories), category, target: { kind: 'category', id: category } }
  const far = [to, from].find((side) => side && !('store' in side))
  if (far) return { text: names.sideLabel(far), category: null }
  if (BY_ASSET.includes(kind))
    return {
      text: txPrincipalLegs(tx)
        .map((leg) => leg.asset.symbol)
        .join(' → '),
      category: null,
    }
  return { text: names.kindNoun(kind), category: null }
}

/** `txTitle` with this vault's names. */
export function useTxTitle(): (tx: Transaction) => TxTitle {
  const { t } = useI18n()
  const context = useTxContext()
  const names: TxTitleNames = {
    ...context,
    kindNoun: (kind) => t(`tx.kindNoun.${kind}`),
    exchangeTo: (symbol) => t('tx.exchangeTo', { symbol }),
  }
  return (tx) => txTitle(tx, names)
}
