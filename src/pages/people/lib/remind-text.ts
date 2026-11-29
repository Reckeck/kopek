import { formatMoney } from '@/shared/lib/format'

import type { DebtPart } from './people-balances'

type Translate = (key: string, values?: Record<string, unknown>) => string

/**
 * The reminder a person gets (board 849823 «Олег, привет! За тобой 5 620 ₽: 5 000 ₽ займ и 620 ₽ за кафе.»), built
 * from what is owed and what it is made of. Plain text: it leaves the app through «Поделиться» or the clipboard.
 */
// money: plain — the text is shared out of the app, a `<Money>` cannot travel
export function remindText(
  name: string,
  owed: number,
  currency: string,
  parts: readonly DebtPart[],
  t: Translate,
): string {
  // money: plain — the shared text carries the sums as text
  const money = (amount: number, code: string) => formatMoney(amount, { currency: code, decimals: 0 })
  const made = parts
    .map((part) =>
      part.kind === 'loan'
        ? `${money(part.amount, part.currency)} ${t('peopleScreen.part.loan')}`
        : `${money(part.amount, part.currency)} ${t('peopleScreen.part.event', { title: part.title })}`,
    )
    .join(t('peopleScreen.remindDialog.and'))
  return t(made ? 'peopleScreen.remindDialog.textParts' : 'peopleScreen.remindDialog.text', {
    name,
    amount: money(owed, currency),
    parts: made,
  })
}
