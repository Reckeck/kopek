/**
 * The shares a purchase sheet shows under each name before it is saved (board 850764: 3 200 on three → 1 067, 1 067,
 * 1 066): the sum cut into `step`s by weight, the steps left over going to the first people. The backend makes the real
 * split; this is its preview.
 */
export function splitPreview(amount: number, weights: number[], step = 1): number[] {
  const total = weights.reduce((sum, weight) => sum + Math.max(weight, 0), 0)
  if (!(amount > 0) || total <= 0 || !(step > 0)) return weights.map(() => 0)
  const units = Math.round(amount / step)
  const exact = weights.map((weight) => (units * Math.max(weight, 0)) / total)
  const floors = exact.map(Math.floor)
  let left = units - floors.reduce((sum, value) => sum + value, 0)
  const order = exact
    .map((value, index) => ({ index, rest: value - Math.floor(value) }))
    .sort((first, second) => second.rest - first.rest)
  for (const { index } of order) {
    if (left <= 0) break
    if (!(weights[index] > 0)) continue
    floors[index] = (floors[index] ?? 0) + 1
    left -= 1
  }
  return floors.map((value) => value * step)
}
