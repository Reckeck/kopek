import { accountContactId, txMeta, txSides } from '@/shared/lib/transactions'

/** What a chain amounts to, for its row and its card (boards 371259, 371443). */
export interface ChainView {
  /** The asset given and the asset got: «₽ → USDT». */
  gave: { symbol: string; amount: number } | null
  got: { symbol: string; amount: number } | null
  /** In the summary's currency. */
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
  /** Someone the money went through (`через Ашота`): the first link's contact. */
  contactId: string | null
}

const sum = (amounts: FlowAmount[], symbol: string) =>
  amounts
    .filter((entry) => entry.asset?.symbol === symbol)
    .reduce((total, entry) => total + Math.abs(Number(entry.amount)), 0)

export function chainView(flow: FlowSummary): ChainView {
  const gaveAsset = flow.gave.find((entry) => entry.asset)?.asset ?? null
  const gotAsset = flow.got.find((entry) => entry.asset)?.asset ?? null
  const gave = gaveAsset ? { symbol: gaveAsset.symbol, amount: sum(flow.gave, gaveAsset.symbol) } : null
  const got = gotAsset ? { symbol: gotAsset.symbol, amount: sum(flow.got, gotAsset.symbol) } : null
  const fee = flow.links.reduce((total, link) => total + Number(link.loss.fee), 0)
  const loss = Number(flow.loss)
  const gaveValue = Number(flow.gave_value)
  const contactId =
    flow.links
      .map(({ tx }) => {
        const { from, to } = txSides(tx)
        return (
          txMeta(tx).contact_id ??
          [from, to].map((side) => (side ? accountContactId(side) : null)).find(Boolean) ??
          null
        )
      })
      .find(Boolean) ?? null
  return {
    gave,
    got,
    loss,
    fee,
    rate: loss - fee,
    share: gaveValue > 0 ? loss / gaveValue : 0,
    dealRate: gave && got?.amount ? gave.amount / got.amount : null,
    // What a unit got was worth at the market, in what was given: the got value over the given value's rate.
    marketRate:
      gave && got?.amount && gaveValue > 0 ? (gave.amount / gaveValue) * (Number(flow.got_value) / got.amount) : null,
    steps: flow.links.length,
    contactId,
  }
}
