/** How the amount that came differs from the expected one: `less` / `more` and by how much; `null` when the same. */
export function differenceOf(expected: string, came: string): { side: 'less' | 'more'; by: string } | null {
  const gap = Number(came) - Number(expected)
  if (!Number.isFinite(gap) || gap === 0 || !(Number(came) > 0)) return null
  return { side: gap < 0 ? 'less' : 'more', by: String(Math.abs(gap)) }
}
