import { getTheme } from '@/shared/lib/theme/registry'
import type { ThemeToken } from '@/shared/lib/theme/tokens'

/** The board's tones, as tokens: bank, crypto, property, accent, over. */
const TONES: ThemeToken[] = ['--chart-bank', '--chart-crypto', '--chart-property', '--chart-accent', '--chart-over']

/**
 * The colours of «Цвет и заметка». The mockup draws the colour row once, on the category icon sheet (board 525572,
 * «Цвет фона»): a «none» swatch, then the chart tones bank, crypto, property, accent and over. An account keeps its
 * colour as a hex (`Store.color`) that tints its icon, so the row offers those tones as the hexes of the default light
 * theme (the board's values); the soft tones of that board are icon backgrounds and would vanish as a tint.
 * `''` is «no colour».
 */
export const ACCOUNT_COLORS: readonly string[] = [
  '',
  ...TONES.map((token) => normalizeColor(getTheme('default-light')?.tokens[token] ?? '')).filter(Boolean),
]

/** The swatches to show: the palette, and an account's own colour from before (an import, an older app) at its end. */
export function accountSwatches(current: string): string[] {
  const own = normalizeColor(current)
  return own && !ACCOUNT_COLORS.includes(own) ? [...ACCOUNT_COLORS, own] : [...ACCOUNT_COLORS]
}

/** A stored colour as the palette writes it: trimmed, lower-case; anything but a 3- or 6-digit hex is «none». */
export function normalizeColor(color: string): string {
  const value = color.trim().toLowerCase()
  return /^#([0-9a-f]{3}|[0-9a-f]{6})$/.test(value) ? value : ''
}
