/**
 * The crypto gain of the mock (receipt-tax-cashback M5): `reports/src/taxes/crypto.rs`. The mock closes no trades, so the
 * year's rows are a fixed demo set (three trades: a profit, a loss, a sale of unknown cost; the method changes the cost
 * of the first one); the summary arithmetic is the
 * core's — `gain = proceeds − cost − fee`, the unknown cost counts nothing, the tax is `max(gain, 0) × rate`.
 */

/** The demo's first sale costs less by FIFO (the oldest lot) than by the average of its lots. */
const AVERAGE_COST_OF: Record<string, string> = { btc: '312000' }

const DEMO: Omit<CryptoTradeRow, 'gain'>[] = [
  {
    date: '03-14',
    store: 'Bybit',
    asset: 'btc',
    quantity: '0.05',
    proceeds: '330000',
    cost: '300000',
    fee: '500',
    cost_known: true,
  },
  {
    date: '06-02',
    store: 'Bybit',
    asset: 'eth',
    quantity: '1',
    proceeds: '300000',
    cost: '310000',
    fee: '400',
    cost_known: true,
  },
  {
    date: '09-20',
    store: 'Cold',
    asset: 'sol',
    quantity: '20',
    proceeds: '150000',
    cost: '0',
    fee: '0',
    cost_known: false,
  },
]

function rowOf(trade: Omit<CryptoTradeRow, 'gain'>, year: number, method: CryptoMethod): CryptoTradeRow {
  const cost = method === 'average_cost' ? (AVERAGE_COST_OF[trade.asset] ?? trade.cost) : trade.cost
  const gain = trade.cost_known ? Number(trade.proceeds) - Number(cost) - Number(trade.fee) : 0
  return { ...trade, cost, date: `${year}-${trade.date}`, gain: String(gain) }
}

export function cryptoGain(year: number, rate: string | undefined, method: CryptoMethod): CryptoGain {
  const rows = DEMO.map((trade) => rowOf(trade, year, method))
  const gains = rows.map((row) => Number(row.gain))
  const profit = gains.filter((gain) => gain > 0).reduce((sum, gain) => sum + gain, 0)
  const loss = gains.filter((gain) => gain < 0).reduce((sum, gain) => sum + gain, 0)
  const gain = profit + loss
  const byAsset = rows.map((row) => ({
    asset: row.asset,
    trades: 1,
    proceeds: row.proceeds,
    cost: row.cost,
    fee: row.fee,
    gain: row.gain,
  }))
  return {
    trades: rows.length,
    profit: String(profit),
    loss: String(loss),
    gain: String(gain),
    ...(rate ? { rate, tax: String(Math.round((Math.max(gain, 0) * Number(rate)) / 100)) } : {}),
    rows,
    by_asset: byAsset.sort((left, right) => left.asset.localeCompare(right.asset)),
    unknown_cost: rows.filter((row) => !row.cost_known).length,
    no_rate: 0,
    method,
  }
}
