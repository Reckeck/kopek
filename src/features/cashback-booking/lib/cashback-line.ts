import { i18n } from '@/shared/config/i18n'
import { positiveAmount } from '@/shared/lib/form'

/** The cashback of one purchase as the editor holds it (receipt-tax-cashback D9): a sum on an account, arrived or awaited. */
export interface CashbackLine {
  amount: string
  asset: AssetRef | null
  storeId: string
  /** «Уже пришёл»: booked now; otherwise an expected item waits for it. */
  arrived: boolean
  /** The window it is awaited in, `YYYY-MM-DD`; blank = the card rule's delay. */
  earliest: string
  latest: string
}

export function emptyLine(storeId = ''): CashbackLine {
  return { amount: '', asset: null, storeId, arrived: false, earliest: '', latest: '' }
}

/** The line a proposal makes: arrived at once when the rule waits for nothing (`delay_days = 0`), else awaited. */
export function lineFromProposal(proposal: CashbackProposal): CashbackLine {
  return {
    amount: proposal.amount,
    asset: proposal.asset,
    storeId: proposal.store_id,
    arrived: !proposal.expected_window,
    earliest: proposal.expected_window?.earliest ?? '',
    latest: proposal.expected_window?.latest ?? '',
  }
}

/** Whether the line stands for a cashback at all: «0 allowed» means none (nothing is booked). */
export function hasCashback(line: CashbackLine | null): line is CashbackLine {
  return line !== null && Number(line.amount) > 0
}

/** What the core takes; `null` while there is no cashback. */
export function bookingOf(line: CashbackLine | null): CashbackBooking | null {
  if (!hasCashback(line) || !line.asset) return null
  return {
    amount: line.amount.trim(),
    asset: line.asset,
    store_id: line.storeId,
    arrived: line.arrived,
    ...(!line.arrived && line.earliest && line.latest ? { earliest: line.earliest, latest: line.latest } : {}),
  }
}

export type LineField = 'amount' | 'asset' | 'store'

/** What the core would refuse, said under the field on save (rule 13); a blank or zero amount is «no cashback», fine. */
export function lineErrors(line: CashbackLine): Record<LineField, string | null> {
  const typed = line.amount.trim() !== '' && Number(line.amount) !== 0
  const t = i18n.global.t
  return {
    amount: typed ? positiveAmount(line.amount) : null,
    asset: typed && !line.asset ? t('cashbackLine.assetRequired') : null,
    store: typed && !line.storeId ? t('cashbackLine.storeRequired') : null,
  }
}
