/**
 * The crypto gain of the mock (receipt-tax-cashback M5): `reports/src/taxes/crypto.rs`. The mock closes no trades, so the
 * year's rows are a fixed demo set (three trades: a profit, a loss, a sale of unknown cost; the method changes the cost
 * of the first one); the summary arithmetic is the
 * core's — `gain = proceeds − cost − fee`, an unknown cost makes the whole proceeds the gain, the tax is the
 * 13 %/15 % scale (13 % up to 2 400 000 ₽ of the year's п.6 bases, 15 % above) of `max(gain, 0)`.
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
  const gain = trade.cost_known ? Number(trade.proceeds) - Number(cost) - Number(trade.fee) : Number(trade.proceeds)
  return { ...trade, cost, date: `${year}-${trade.date}`, gain: String(gain) }
}

const SCALE_THRESHOLD = 2_400_000

function scaleOf(earlier: number, base: number): CryptoGain['scale'] {
  const positive = Math.max(base, 0)
  const low = Math.min(positive, Math.max(SCALE_THRESHOLD - earlier, 0))
  const high = positive - low
  return {
    base_low: String(low),
    base_high: String(high),
    tax_low: String((low * 13) / 100),
    tax_high: String((high * 15) / 100),
  }
}

export function cryptoGain(year: number, method: CryptoMethod, earlier = 0): CryptoGain {
  const rows = DEMO.map((trade) => rowOf(trade, year, method))
  const gains = rows.map((row) => Number(row.gain))
  const profit = gains.filter((gain) => gain > 0).reduce((sum, gain) => sum + gain, 0)
  const loss = gains.filter((gain) => gain < 0).reduce((sum, gain) => sum + gain, 0)
  const gain = profit + loss
  const scale = scaleOf(earlier, gain)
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
    earlier_base: String(earlier),
    scale,
    tax: String(Math.round(Number(scale.tax_low) + Number(scale.tax_high))),
    rows,
    by_asset: byAsset.sort((left, right) => left.asset.localeCompare(right.asset)),
    unknown_cost: rows.filter((row) => !row.cost_known).length,
    no_rate: 0,
    method,
  }
}
