/** Kilometres before the service by mileage counts as due (`CarInfo::SERVICE_KM_AHEAD` in the core). */
export const SERVICE_KM_AHEAD = 1000

/** The next service of a car: the date, the mileage, what is left to it and whether it is due now. */
export interface NextService {
  date: string | null
  km: number | null
  kmLeft: number | null
  due: boolean
}

/** What the car card says about the next service; none when neither a date nor a mileage is set. */
export function nextServiceOf(car: CarInfo | null | undefined, today: string): NextService | null {
  if (!car || (!car.service_due_at && car.service_due_km === null)) return null
  const kmLeft = car.service_due_km !== null && car.mileage_km !== null ? car.service_due_km - car.mileage_km : null
  const dueByKm = kmLeft !== null && kmLeft < SERVICE_KM_AHEAD
  const dueByDate = Boolean(car.service_due_at && car.service_due_at <= today)
  return { date: car.service_due_at, km: car.service_due_km, kmLeft, due: dueByKm || dueByDate }
}
