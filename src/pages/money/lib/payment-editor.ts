import type { LocationQuery, LocationQueryRaw } from 'vue-router'

import { PRESET_KEY, type RegularPreset, presetQuery } from '@/shared/lib/regular-preset'

/**
 * The payment editor's address on «Месяц» (D11): the keys `AutomationEditorHost` reads (`?edit=<id>&kind=repeat`,
 * `?new=regular[&preset=]`) laid over the page's own query, so Back closes it and a link opens it again.
 */
const EDITOR_KEYS = ['edit', 'kind', 'new', PRESET_KEY] as const

export const editPaymentQuery = (base: LocationQueryRaw, id: string): LocationQueryRaw => ({
  ...base,
  new: undefined,
  edit: id,
  kind: 'repeat',
})

export const newPaymentQuery = (base: LocationQueryRaw, preset: RegularPreset | null): LocationQueryRaw => ({
  ...base,
  edit: undefined,
  kind: undefined,
  new: 'regular',
  ...(preset ? presetQuery(preset) : {}),
})

/** The query without the editor's keys; the same object when it has none. */
export function withoutPaymentEditor(query: LocationQuery): LocationQuery {
  if (!EDITOR_KEYS.some((key) => key in query)) return query
  return Object.fromEntries(Object.entries(query).filter(([key]) => !(EDITOR_KEYS as readonly string[]).includes(key)))
}
