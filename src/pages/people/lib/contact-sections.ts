import type { ContactListRow } from './contacts-list'

/** One group of «Контакты» shown «по группам» (owner 27.11, Q31): its header and its contacts, in the list's order. */
export interface ContactSection {
  /** The contacts' `group`; empty = «Без группы». */
  group: string
  rows: ContactListRow[]
  /** The group's debt in the base currency: positive — they owe me. */
  net: number
  /** A debt currency had no rate in one of its contacts. */
  missingRate: boolean
}

/** How «Контакты» is laid out: nested under the groups, or one plain list. */
export const CONTACT_LAYOUTS = ['groups', 'list'] as const
export type ContactLayout = (typeof CONTACT_LAYOUTS)[number]

/**
 * The rows nested under their groups: named groups by name, «Без группы» last; a group the chip or the search empties
 * is left out. The rows keep their order inside a group.
 */
export function contactSections(rows: readonly ContactListRow[]): ContactSection[] {
  const byGroup = new Map<string, ContactListRow[]>()
  for (const row of rows) {
    const group = row.group.trim()
    byGroup.set(group, [...(byGroup.get(group) ?? []), row])
  }
  return [...byGroup.entries()]
    .sort(([left], [right]) => (left ? 0 : 1) - (right ? 0 : 1) || left.localeCompare(right))
    .map(([group, members]) => ({
      group,
      rows: members,
      net: members.reduce((sum, row) => sum + row.net, 0),
      missingRate: members.some((row) => row.missingRate),
    }))
}

/** The collapsed groups, kept across visits; `''` stands for «Без группы». */
const COLLAPSED_KEY = 'contacts.collapsed-groups'
const LAYOUT_KEY = 'contacts.layout'

function read(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null
  } catch {
    return null
  }
}

function write(key: string, value: string) {
  try {
    globalThis.localStorage?.setItem(key, value)
  } catch {
    // Private mode or blocked storage: the choice lasts for this visit only.
  }
}

export function savedLayout(): ContactLayout {
  return read(LAYOUT_KEY) === 'list' ? 'list' : 'groups'
}

export function saveLayout(layout: ContactLayout) {
  write(LAYOUT_KEY, layout)
}

export function savedCollapsed(): string[] {
  try {
    const parsed: unknown = JSON.parse(read(COLLAPSED_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}

export function saveCollapsed(groups: readonly string[]) {
  write(COLLAPSED_KEY, JSON.stringify(groups))
}
