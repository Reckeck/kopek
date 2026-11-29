/** Where a part went, by kind of place (`PartPlace` of the transaction entity). */
type Place = 'store' | 'envelope' | 'goal' | 'none'

export interface PartsSummary {
  /** Parts that went somewhere, the remainder left out: «3 из 3». */
  moved: number
  /** Their sum: «· 29 000 ₽». */
  movedSum: number
  /** The bar and its legend under the parts (board 454204): one segment per kind of place, in order. */
  segments: { place: Place; amount: number; share: number }[]
}

const ORDER: Place[] = ['store', 'envelope', 'goal', 'none']

/** The head and the bar of a distributed income's card (board 454204). */
export function partsSummary(parts: { place: Place; amount: number }[]): PartsSummary {
  const moved = parts.filter((part) => part.place !== 'none')
  const total = parts.reduce((sum, part) => sum + part.amount, 0)
  const segments = ORDER.flatMap((place) => {
    const amount = parts.filter((part) => part.place === place).reduce((sum, part) => sum + part.amount, 0)
    return amount > 0 ? [{ place, amount, share: total > 0 ? amount / total : 0 }] : []
  })
  return { moved: moved.length, movedSum: moved.reduce((sum, part) => sum + part.amount, 0), segments }
}
