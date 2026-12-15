/** Units a purchase without a quantity counts as one of, as the core reads them (`kopek-reports::personal_inflation`). */
const PIECE_UNITS = ['', 'шт', 'штука', 'pcs', 'pc', 'piece']

/** Whether a purchase must say how much was bought: the unit is a weight or a volume, not a piece. */
export const needsQuantity = (unit: string | undefined) =>
  !PIECE_UNITS.includes((unit ?? '').trim().toLowerCase().replace(/\.+$/, ''))

/** A purchase whose price cannot be compared: its product is sold by weight and it does not say how much. */
export const lacksQuantity = (point: Pick<ProductPricePoint, 'quantity'>, unit: string | undefined) =>
  needsQuantity(unit) && !(Number(point.quantity ?? 0) > 0)
