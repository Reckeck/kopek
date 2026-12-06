/**
 * Demo operations paid this month «for» other months — a bonus for the month before, the internet for the next one —
 * so «По периоду» and «По дате денег» show different figures (budget rework W3c).
 */

const pad = (value: number) => String(value).padStart(2, '0')

/** The whole month `offset` months from this one, as an operation's period. */
export function monthFor(offset: number, today = new Date()): OpPeriod {
  const first = new Date(today.getFullYear(), today.getMonth() + offset, 1)
  const key = `${first.getFullYear()}-${pad(first.getMonth() + 1)}`
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  return { kind: 'month', start: `${key}-01`, end: `${key}-${pad(last)}` }
}

export function demoPeriodOps(
  common: (hours: number, comment: string, categories?: string[]) => TxCommonInput,
  bankId: string,
  rub: AssetIdent,
  details: KindDetails,
): TransactionInput[] {
  return [
    {
      type: 'topup',
      common: { ...common(120, 'Премия за прошлый месяц', ['salary']), period: monthFor(-1) },
      store_id: bankId,
      asset: rub,
      amount: '12000',
      fee: null,
      from: null,
      details,
    },
    {
      type: 'payment',
      common: { ...common(100, 'Интернет за следующий месяц', ['groceries']), period: monthFor(1) },
      store_id: bankId,
      asset: rub,
      amount: '900',
      fee: null,
      to: { raw: 'Провайдер' },
      details,
    },
  ]
}
