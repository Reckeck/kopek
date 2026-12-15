/**
 * «Моя инфляция» (purchase-items W3) in the mock, by the rules of `kopek-reports::personal_inflation`: a fixed basket,
 * prices in a straight line between purchases and never carried past the last one, the latest run of months that share
 * enough products. Plain numbers here: the core counts in decimals.
 */

import { mockInflationOverview } from './commands-rates'
import { lineProduct, purchases } from './products'
import type { MockBought } from './products'

const MIN_PRODUCTS = 3
const WINDOW_STEPS = 12
const SUSPECT_TIMES = 5
const SUSPECT_SHARE = 4
const PIECE_UNITS = ['', 'шт', 'штука', 'pcs', 'pc', 'piece']

interface PricedLine {
  month: number
  unitPrice: number
  quantity: number
  spent: number
}
interface Basket {
  product: Product
  priced: PricedLine[]
  lines: number
  withoutQuantity: number
}
interface Priced extends Basket {
  prices: (number | null)[]
  /** Left out for a price far from the product's others. */
  suspectLines: number
  quantity: number
  spent: number
}
type Placed = MockBought & { month: number }

const round = (value: number) => String(Math.round(value * 1e4) / 1e4 || 0)
/** A price below one unit of money keeps 4 digits, not 4 places. */
const shownPrice = (price: number) =>
  price >= 1 ? round(price) : price.toFixed(Math.min(20, 3 - Math.floor(Math.log10(price)))).replace(/0+$/, '')
const farApart = (one: number, other: number) => one >= other * SUSPECT_TIMES || other >= one * SUSPECT_TIMES
const monthNumber = (date: Date) => date.getFullYear() * 12 + date.getMonth()
const monthKey = (month: number) => `${Math.floor(month / 12)}-${String((month % 12) + 1).padStart(2, '0')}`
const linked = (entry: Priced, step: number) => entry.prices[step - 1] !== null && entry.prices[step] !== null
const cost = (entry: Priced, month: number) => entry.quantity * (entry.prices[month] ?? 0)
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

function quantityOf(product: Product, line: PurchaseItem): number | null {
  const quantity = Number(line.quantity ?? 0)
  if (quantity > 0) return quantity
  const unit = (product.unit ?? '').trim().toLowerCase().replace(/\.+$/, '')
  return PIECE_UNITS.includes(unit) ? 1 : null
}

function median(prices: number[]): number {
  const sorted = [...prices].sort((left, right) => left - right)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

/** The month prices with the lines between purchases; `null` when two of one month or of two in a row are far apart. */
function monthPrices(lines: PricedLine[]): (number | null)[] | null {
  const prices: (number | null)[] = Array.from({ length: WINDOW_STEPS + 1 }, () => null)
  let before: [number, number] | null = null
  for (const month of [...new Set(lines.map((line) => line.month))].sort((left, right) => left - right)) {
    const unitPrices = lines.filter((line) => line.month === month).map((line) => line.unitPrice)
    if (farApart(Math.max(...unitPrices), Math.min(...unitPrices))) return null
    const price = median(unitPrices)
    if (month >= 0) prices[month] = price
    if (before && month >= 0 && month - before[0] <= WINDOW_STEPS) {
      const [from, start] = before
      if (farApart(price, start)) return null
      for (let between = Math.max(from + 1, 0); between < month; between++)
        prices[between] = start + ((price - start) * (between - from)) / (month - from)
    }
    before = [month, price]
  }
  return prices
}

/** W3.6a: without the few lines far from the usual price, priced; `null` when nobody can tell which are right. */
function priceBasket(basket: Basket): Priced | null {
  const usual = basket.priced.length ? median(basket.priced.map((line) => line.unitPrice)) : 0
  const kept = basket.priced.filter((line) => !farApart(line.unitPrice, usual))
  const suspectLines = basket.priced.length - kept.length
  const prices = suspectLines * SUSPECT_SHARE <= basket.priced.length ? monthPrices(kept) : null
  if (!prices) return null
  const inside = kept.filter((line) => line.month >= 0)
  const [quantity, spent] = [sum(inside.map((line) => line.quantity)), sum(inside.map((line) => line.spent))]
  return { ...basket, prices, suspectLines, quantity, spent }
}

function basketsOf(bought: Placed[]): Basket[] {
  const baskets = new Map<string, Basket>()
  for (const { line, month } of bought) {
    const product = lineProduct(line)
    if (!product || !(Number(line.price) > 0)) continue
    const basket = baskets.get(product.id) ?? { product, priced: [], lines: 0, withoutQuantity: 0 }
    baskets.set(product.id, basket)
    const inside = month >= 0 ? 1 : 0
    const quantity = quantityOf(product, line)
    basket.lines += inside
    if (quantity === null) {
      basket.withoutQuantity += inside
      continue
    }
    const spent = Number(line.price)
    basket.priced.push({ month, unitPrice: spent / quantity, quantity, spent })
  }
  return [...baskets.values()].filter((basket) => basket.lines > 0)
}

const about = ({ id, name, unit, archived }: Product) => ({ product_id: id, name, unit: unit ?? null, archived })

const leftOut = (basket: Basket, reason: PersonalInflationReason, lines = basket.lines, counted = false) => ({
  ...about(basket.product),
  reason,
  lines,
  counted,
})

/** What is to be said of a product: the lines it lost, else why it is not in the figure. */
function remarks(entry: Priced, counted: boolean): PersonalInflationLeftOut[] {
  const lost = [
    ...(entry.suspectLines ? [leftOut(entry, 'suspect', entry.suspectLines, counted)] : []),
    ...(entry.withoutQuantity ? [leftOut(entry, 'no_quantity', entry.withoutQuantity, counted)] : []),
  ]
  if (counted || lost.length) return lost
  return [leftOut(entry, entry.prices.filter((price) => price !== null).length > 1 ? 'outside_run' : 'one_month')]
}

function figureOf(priced: Priced[], first: number, last: number, start: number, named: number) {
  const indexes = [100]
  const points = new Map<Priced, number>()
  const sets = new Set<string>()
  for (let month = first + 1; month <= last; month++) {
    const members = priced.filter((entry) => linked(entry, month))
    sets.add(members.map((entry) => entry.product.id).join())
    const index = indexes[indexes.length - 1]
    const base = sum(members.map((entry) => cost(entry, month - 1)))
    for (const entry of members)
      points.set(entry, (points.get(entry) ?? 0) + (index * (cost(entry, month) - cost(entry, month - 1))) / base)
    indexes.push((index * sum(members.map((entry) => cost(entry, month)))) / base)
  }
  const products = [...points].map(([entry, contribution]): PersonalInflationProduct => {
    const known = entry.prices.flatMap((price, month) =>
      price !== null && month >= first && month <= last ? [{ month, price }] : [],
    )
    const [from, to] = [known[0], known[known.length - 1]]
    return {
      ...about(entry.product),
      first_month: monthKey(start + from.month),
      last_month: monthKey(start + to.month),
      first_price: shownPrice(from.price),
      last_price: shownPrice(to.price),
      change_pct: round((to.price / from.price) * 100 - 100),
      contribution: round(contribution),
    }
  })
  const figure: PersonalInflationFigure = {
    first_month: monthKey(start + first),
    last_month: monthKey(start + last),
    span_months: last - first,
    points: indexes.map((index, step) => ({ month: monthKey(start + first + step), index: round(index) })),
    change_pct: round(indexes[indexes.length - 1] - 100),
    products_counted: points.size,
    covered_pct: round((sum([...points.keys()].map((entry) => entry.spent)) / named) * 100),
    same_products: sets.size === 1,
    products: products.sort(
      (left, right) => Number(right.contribution) - Number(left.contribution) || left.name.localeCompare(right.name),
    ),
  }
  return { figure, counted: new Set(points.keys()) }
}

function currencyInflation(currency: string, bought: Placed[], start: number): PersonalInflationCurrency {
  const left: PersonalInflationLeftOut[] = []
  const priced: Priced[] = []
  for (const basket of basketsOf(bought)) {
    const entry = priceBasket(basket)
    if (!entry) left.push(leftOut(basket, 'suspect'))
    else if (entry.quantity > 0) priced.push(entry)
    else left.push(...remarks(entry, false))
  }
  const counts = Array.from(
    { length: WINDOW_STEPS },
    (_unused, at) => priced.filter((entry) => linked(entry, at + 1)).length,
  )
  let last = WINDOW_STEPS
  while (last > 0 && counts[last - 1] < MIN_PRODUCTS) last--
  let first = last
  while (first > 0 && counts[first - 1] >= MIN_PRODUCTS) first--
  const named = bought.filter(({ line, month }) => month >= 0 && (lineProduct(line) || line.title.trim()))
  const run = last > 0 ? figureOf(priced, first, last, start, sum(named.map(({ line }) => Number(line.price)))) : null
  for (const entry of priced) left.push(...remarks(entry, !!run?.counted.has(entry)))
  const until = monthKey(start + (run ? last : WINDOW_STEPS))
  const series = mockInflationOverview().find((entry) => entry.currency === currency)?.series ?? []
  return {
    currency,
    products_ready: Math.max(...counts),
    figure: run?.figure ?? null,
    left_out: left.sort((one, other) => one.name.localeCompare(other.name)),
    official: series.filter((reading) => reading.month <= until).at(-1) ?? null,
  }
}

export function personalInflation(input: PersonalInflationInput): PersonalInflation {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(input.month))
    throw { code: 'INVALID_INPUT', message: `month ${input.month}: expected YYYY-MM` }
  const [year, month] = input.month.split('-').map(Number)
  const start = year * 12 + month - 1 - WINDOW_STEPS
  const currencies = new Map<string, Placed[]>()
  for (const item of purchases()) {
    const at = monthNumber(new Date(item.secs * 1000)) - start
    if (Math.abs(at) <= WINDOW_STEPS)
      currencies.set(item.currency, [...(currencies.get(item.currency) ?? []), { ...item, month: at }])
  }
  const ofProducts = (bought: Placed[]) => sum(basketsOf(bought).map((basket) => basket.lines))
  return {
    month: input.month,
    window_start: monthKey(start),
    products_needed: MIN_PRODUCTS,
    currencies: [...currencies]
      .filter(([, bought]) => ofProducts(bought) > 0)
      .sort(([, left], [, right]) => ofProducts(right) - ofProducts(left))
      .map(([currency, bought]) => currencyInflation(currency, bought, start)),
  }
}
