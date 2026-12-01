/** The newest services first (board «Account — Vehicle», «Обслуживание»); `limit` cuts the card's short list. */
export function newestServices(car: CarInfo | null | undefined, limit?: number): ServiceEntry[] {
  const sorted = [...(car?.service_log ?? [])].sort((left, right) => right.date.localeCompare(left.date))
  return limit === undefined ? sorted : sorted.slice(0, limit)
}

/** The ОСАГО of «Скоро»: its end and price; the end falls back to the old `osago_until`. None without an end. */
export function osagoOf(
  car: CarInfo | null | undefined,
): { validTo: string; amount: string | null; currency: string } | null {
  const validTo = car?.osago?.valid_to ?? car?.osago_until ?? null
  if (!validTo) return null
  return { validTo, amount: car?.osago?.amount ?? null, currency: car?.osago?.currency ?? '' }
}

/** Whether the ownership line has anything to say: a cost per month above zero. */
export const costWorthShowing = (costs: CarCosts | null | undefined): costs is CarCosts =>
  Boolean(costs && Number(costs.per_month) > 0)
