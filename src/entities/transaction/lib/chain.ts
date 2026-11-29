import { accountContactId, txId, txKind, txMeta, txPrincipalLegs, txSides } from '@/shared/lib/transactions'

/** What a chain amounts to, for its row and its card (boards 371259, 371443). */
export interface ChainView {
  /** `exchange`: a link swaps one asset for another; `linked`: plain operations tied together. */
  kind: 'exchange' | 'linked'
  /** The asset given and the asset got: «₽ → USDT». Only of an exchange, from its own legs. */
  gave: { symbol: string; amount: number } | null
  got: { symbol: string; amount: number } | null
  /** In the summary's currency; of the links that take part in the exchange. */
  loss: number
  fee: number
  /** The part of the loss that is the rate, not the fee. */
  rate: number
  /** The loss against what was given: 0.021 for 2,1 %. */
  share: number
  /** One unit got, in what was given and at the market (`93,75 ₽ · рынок 92,10 ₽`). */
  dealRate: number | null
  marketRate: number | null
  steps: number
  /** Someone the money went through (`через Ашота`): a contact two or more links share. */
  contactId: string | null
  /** The links the figures are made of: the exchange and what funds it, or every link of a plain chain. */
  counted: Transaction[]
  /** Links of an exchange chain that stay outside its figures («Связано»). */
  related: Transaction[]
  /** A plain chain's net per asset, signed. */
  net: { symbol: string; amount: number }[]
}

interface Swap {
  gave: { symbol: string; amount: number }
  got: { symbol: string; amount: number }
}

/** What a swapping operation gave and got (a convert, a spot trade); `null` for any other and for a same-asset convert. */
function swapOf(tx: Transaction): Swap | null {
  const kind = txKind(tx)
  const read = (give: AssetRef, giveAmount: string, get: AssetRef, getAmount: string): Swap | null =>
    give.symbol === get.symbol
      ? null
      : {
          gave: { symbol: give.symbol, amount: Math.abs(Number(giveAmount)) },
          got: { symbol: get.symbol, amount: Math.abs(Number(getAmount)) },
        }
  if (kind === 'convert') {
    const { from, to } = (tx as { convert: ConvertTx }).convert
    return read(from.asset, from.amount, to.asset, to.amount)
  }
  if (kind === 'trade_spot') {
    const { sold, bought } = (tx as { trade_spot: TradeSpotTx }).trade_spot
    return read(sold.asset, sold.qty, bought.asset, bought.qty)
  }
  return null
}

/** What `amount` of `symbol` was worth, from the flow's own valuation of that asset; `null` when it has none. */
function worth(entries: FlowAmount[], symbol: string, amount: number): number | null {
  const rows = entries.filter((entry) => entry.asset?.symbol === symbol)
  const units = rows.reduce((total, entry) => total + Math.abs(Number(entry.amount)), 0)
  const value = rows.reduce((total, entry) => total + Number(entry.value), 0)
  return units > 0 && value > 0 ? (value / units) * amount : null
}

const contactOf = (tx: Transaction): string | null => {
  const { from, to } = txSides(tx)
  return txMeta(tx).contact_id ?? [from, to].map((side) => (side ? accountContactId(side) : null)).find(Boolean) ?? null
}

/** The contact most links share, when at least two do (or the only link has one). */
function sharedContact(links: Transaction[]): string | null {
  const counts = new Map<string, number>()
  for (const tx of links) {
    const contact = contactOf(tx)
    if (contact) counts.set(contact, (counts.get(contact) ?? 0) + 1)
  }
  const [best] = [...counts].sort((left, right) => right[1] - left[1])
  return best && (best[1] >= 2 || links.length === 1) ? best[0] : null
}

/**
 * The kind of a chain comes from what it holds. Without a link that swaps one asset for another it is
 * `linked`: plain operations, shown neutral. With one, the figures are those of the exchange links of
 * the first pair plus the links that fund them (own-wallet moves of the given asset before, of the got
 * asset after, or anything with the exchange's contact); the rest is `related` and never summed.
 */
export function chainView(flow: FlowSummary): ChainView {
  const links = flow.links.map((link) => link.tx)
  const lossOf = new Map(flow.links.map((link) => [txId(link.tx), link.loss]))
  const firstSwap = links.find((tx) => swapOf(tx))
  const first = firstSwap ? swapOf(firstSwap) : null
  const base = {
    steps: links.length,
    contactId: sharedContact(links),
  }
  if (!firstSwap || !first) {
    const net = new Map<string, number>()
    for (const leg of links.flatMap(txPrincipalLegs))
      net.set(leg.asset.symbol, (net.get(leg.asset.symbol) ?? 0) + Number(leg.amount))
    return {
      ...base,
      kind: 'linked',
      gave: null,
      got: null,
      loss: 0,
      fee: 0,
      rate: 0,
      share: 0,
      dealRate: null,
      marketRate: null,
      counted: links,
      related: [],
      net: [...net].map(([symbol, amount]) => ({ symbol, amount })),
    }
  }
  const gaveSymbol = first.gave.symbol
  const gotSymbol = first.got.symbol
  const sameSwap = (tx: Transaction) => {
    const swap = swapOf(tx)
    return swap?.gave.symbol === gaveSymbol && swap.got.symbol === gotSymbol
  }
  const swaps = links.filter(sameSwap).map((tx) => swapOf(tx) as Swap)
  const swapContact = contactOf(firstSwap)
  const swapAt = links.indexOf(firstSwap)
  const funds = (tx: Transaction): boolean => {
    if (sameSwap(tx)) return false
    const symbols = new Set(txPrincipalLegs(tx).map((leg) => leg.asset.symbol))
    const move = txKind(tx) === 'transfer'
    const before = links.indexOf(tx) < swapAt
    if (move && symbols.has(before ? gaveSymbol : gotSymbol)) return true
    return swapContact !== null && contactOf(tx) === swapContact && symbols.has(before ? gaveSymbol : gotSymbol)
  }
  const counted = links.filter((tx) => sameSwap(tx) || funds(tx))
  const related = links.filter((tx) => !counted.includes(tx))
  const gaveAmount = swaps.reduce((total, swap) => total + swap.gave.amount, 0)
  const gotAmount = swaps.reduce((total, swap) => total + swap.got.amount, 0)
  const fee = counted.reduce((total, tx) => total + Number(lossOf.get(txId(tx))?.fee ?? 0), 0)
  const loss = counted.reduce((total, tx) => total + Number(lossOf.get(txId(tx))?.total ?? 0), 0)
  const gaveValue = worth(flow.gave, gaveSymbol, gaveAmount) ?? 0
  const gotValue = worth(flow.got, gotSymbol, gotAmount)
  return {
    ...base,
    kind: 'exchange',
    gave: { symbol: gaveSymbol, amount: gaveAmount },
    got: { symbol: gotSymbol, amount: gotAmount },
    loss,
    fee,
    rate: loss - fee,
    share: gaveValue > 0 ? loss / gaveValue : 0,
    dealRate: gotAmount > 0 ? gaveAmount / gotAmount : null,
    // What a unit got was worth at the market, in what was given.
    marketRate:
      gotAmount > 0 && gaveValue > 0 && gotValue !== null ? (gaveAmount / gaveValue) * (gotValue / gotAmount) : null,
    counted,
    related,
    net: [],
  }
}

/** `Обмен ₽ → USDT` for an exchange, `Связанные операции · 3` otherwise: never a «?». */
export function chainTitle(
  view: ChainView,
  t: (key: string, params?: Record<string, unknown>) => string,
  symbol: (code: string) => string,
): string {
  if (view.kind === 'exchange' && view.gave && view.got)
    return t('chain.title', { gave: symbol(view.gave.symbol), got: symbol(view.got.symbol) })
  return t('chain.linkedTitle', { count: view.steps })
}
