/** What a new regular payment starts with when it is made from a hint (a repeating payment the budget found). */
export interface RegularPreset {
  /** Who is paid, as the payments name them; becomes the comment and the name. */
  payee?: string
  category?: string
  amount?: string
  /** Day of the month, 1..28 (a later one is kept at 28). */
  day?: number
}

export const PRESET_KEY = 'preset'

/** The address part that carries the preset to the editor: `?preset=<json>`. */
export function presetQuery(preset: RegularPreset): Record<string, string> {
  return { [PRESET_KEY]: JSON.stringify(preset) }
}

/** The preset in an address query value; none when absent or unreadable. */
export function readPreset(value: unknown): RegularPreset | null {
  const text = Array.isArray(value) ? value[0] : value
  if (typeof text !== 'string' || !text) return null
  try {
    const parsed = JSON.parse(text) as RegularPreset
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}
