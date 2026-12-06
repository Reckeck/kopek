/**
 * Demo operations paid this month «for» other months — a bonus for the month before, the internet for the next one,
 * an insurance for three months spread evenly — so «По периоду» and «По дате денег» show different figures (budget
 * rework W3c, W3d).
 */

const pad = (value: number) => String(value).padStart(2, '0')

/** The whole month `offset` months from this one, as an operation's period. */
export function monthFor(offset: number, today = new Date()): OpPeriod {
  const first = new Date(today.getFullYear(), today.getMonth() + offset, 1)
  const key = `${first.getFullYear()}-${pad(first.getMonth() + 1)}`
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  return { kind: 'month', start: `${key}-01`, end: `${key}-${pad(last)}` }
}

/** This month and the two after it, as an operation's period. */
export function quarterFrom(today = new Date()): OpPeriod {
  return { kind: 'range', start: monthFor(0, today).start, end: monthFor(2, today).end }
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
    {
      type: 'payment',
      common: {
        ...common(90, 'Страховка на три месяца', ['insurance']),
        period: quarterFrom(),
        // `even` is derived afresh by the mock, as the core does.
        spread: { mode: 'even', shares: [] },
      },
      store_id: bankId,
      asset: rub,
      amount: '6000',
      fee: null,
      to: { raw: 'Страховая' },
      details,
    },
  ]
}
