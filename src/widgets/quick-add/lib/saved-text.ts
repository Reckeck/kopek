import { categoriesText } from '@/shared/lib/categories'
import { formatMoney } from '@/shared/lib/format'
import { txKind, txMeta, txPrincipalLegs } from '@/shared/lib/transactions'

type Translate = (key: string, named?: Record<string, unknown>) => string

const SAID_KINDS = new Set(['payment', 'convert', 'transfer', 'topup'])

/** `Payment 340 ₽ · Groceries saved`: what was just written, in the toast after a save. */
export function savedText(tx: Transaction, categories: Category[] | undefined, t: Translate): string {
  const kind = txKind(tx)
  const said = SAID_KINDS.has(kind) ? kind : 'other'
  const leg = txPrincipalLegs(tx)[0]
  // money: plain — the toast after a save is text
  const amount = leg ? formatMoney(Math.abs(Number(leg.amount)), { currency: leg.asset.symbol }) : ''
  const keys = txMeta(tx).categories
  const what = [
    [said === 'other' ? '' : t(`tx.kindTab.${kind}`), amount].filter(Boolean).join(' '),
    keys.length ? categoriesText(keys, categories, t) : '',
  ]
    .filter(Boolean)
    .join(' · ')
  return t(`quickAdd.saved.${said}`, { what })
}
