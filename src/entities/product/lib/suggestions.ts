/**
 * The product select of «Что купили» (purchase-items W2.2, W4.3), as pure rules: what a row says and whether «Создать «…»» is
 * offered. Names compare as the core compares them: case aside, runs of spaces as one.
 */

/** A name as the directory compares it (`kopek-money::products`). */
export const nameKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase()

/** «Создать «…»» is the last row while something is typed and no row is that exact name. */
export function offersCreate(query: string, rows: readonly Pick<ProductSuggestion, 'name'>[]): boolean {
  const wanted = nameKey(query)
  return wanted !== '' && !rows.some((row) => nameKey(row.name) === wanted)
}

/**
 * The previous query's rows that still answer what is typed now (W3.9), by the core's own match: the name contains the
 * text. They stay on screen while the new answer loads.
 */
export function matchingRows<Row extends Pick<ProductSuggestion, 'name'>>(typed: string, rows: readonly Row[]): Row[] {
  const wanted = nameKey(typed)
  return rows.filter((row) => nameKey(row.name).includes(wanted))
}

/** What Enter takes of the rows: the one named exactly as typed, else the best match; nothing until something is typed. */
export function enterRow<Row extends Pick<ProductSuggestion, 'name'>>(typed: string, rows: readonly Row[]): Row | null {
  const wanted = nameKey(typed)
  if (!wanted) return null
  return rows.find((row) => nameKey(row.name) === wanted) ?? rows[0] ?? null
}

/** How a picked row fills its line: the product, its name, and the price and quantity of its last purchase. */
export interface ProductPick {
  productId: string
  name: string
  /** The last price in the line's currency; `null` when it was never bought in it (the typed price stays). */
  price: string | null
  quantity: string | null
}

export const pickOf = (product: Pick<Product, 'id' | 'name'>, row?: ProductSuggestion | null): ProductPick => ({
  productId: product.id,
  name: product.name,
  price: row?.last_price ?? null,
  quantity: row?.last_quantity ?? null,
})
