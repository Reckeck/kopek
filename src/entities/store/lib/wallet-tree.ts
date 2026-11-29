import type { Component } from 'vue'

import { decimalAdd } from '@/shared/lib/decimal'

import type { WalletRow } from './wallet-option'

/** A wallet a picker offers: what its money is for, its subtree in the base currency, its path and its row. */
export interface WalletEntry {
  purpose: Purpose
  base: string
  path: string[]
  row: WalletRow
  /** The icon of the wallet's kind, for a parent that is not on offer (a sub-account's own icon is its template's). */
  kindIcon?: Component
  /** The colour of the wallet's parent (Q96), for that parent drawn as a heading. */
  parentColor?: string
}

/**
 * One line of the wallet tree. A sub-account shows only its own name under its parent («Futures» under «Bybit»).
 * `row` is `null` for a parent the caller does not offer (a group that holds live sub-accounts): it is drawn as a
 * plain heading of its children, never picked.
 */
export interface WalletTreeItem {
  key: string
  name: string
  row: WalletRow | null
  depth: number
  parentKey: string | null
  childKeys: string[]
  icon: Component
  color: string | undefined
}

export interface WalletTreeGroup {
  /** `null`: one tree of every wallet, not split by purpose (the merge picker, Q102). */
  purpose: Purpose | null
  /** Sum of the offered wallets in the base currency. */
  total: string
  /** Every line in tree order: a parent, then its whole subtree. */
  items: WalletTreeItem[]
}

const PURPOSES: Purpose[] = ['everyday', 'savings', 'investment', 'transit']
const keyOf = (path: readonly string[]) => path.join('\u0000')

/** The lines of one group: each wallet under its parent, a missing parent added as a heading. */
function groupItems(entries: WalletEntry[]): WalletTreeItem[] {
  const byKey = new Map<string, WalletTreeItem>()
  const roots: WalletTreeItem[] = []
  const place = (item: WalletTreeItem) => {
    byKey.set(item.key, item)
    const parent = item.parentKey === null ? undefined : byKey.get(item.parentKey)
    if (parent) parent.childKeys.push(item.key)
    else roots.push(item)
  }
  for (const entry of entries) {
    for (let level = 1; level < entry.path.length; level++) {
      const prefix = entry.path.slice(0, level)
      if (byKey.has(keyOf(prefix))) continue
      place({
        key: keyOf(prefix),
        name: prefix[level - 1],
        row: null,
        depth: level - 1,
        parentKey: level > 1 ? keyOf(prefix.slice(0, -1)) : null,
        childKeys: [],
        icon: entry.kindIcon ?? entry.row.icon,
        color: level === entry.path.length - 1 ? entry.parentColor : undefined,
      })
    }
    const key = keyOf(entry.path)
    const known = byKey.get(key)
    if (known) {
      known.row = entry.row
      known.color = entry.row.color
      continue
    }
    place({
      key,
      name: entry.row.title,
      row: entry.row,
      depth: entry.path.length - 1,
      parentKey: entry.path.length > 1 ? keyOf(entry.path.slice(0, -1)) : null,
      childKeys: [],
      icon: entry.row.icon,
      color: entry.row.color,
    })
  }
  const ordered: WalletTreeItem[] = []
  const walk = (item: WalletTreeItem) => {
    ordered.push(item)
    for (const child of item.childKeys) {
      const next = byKey.get(child)
      if (next) walk(next)
    }
  }
  for (const root of roots) walk(root)
  return ordered
}

/**
 * One tree without sections still reads everyday money first (owner, 30.11): a top wallet ranks by the most everyday
 * purpose in its subtree, then savings, investment, transit; the callers' order stays within a rank and a subtree.
 */
function everydayFirst(entries: WalletEntry[]): WalletEntry[] {
  const rank = new Map<string, number>()
  for (const entry of entries) {
    const top = entry.path[0] ?? ''
    const own = PURPOSES.indexOf(entry.purpose)
    rank.set(top, Math.min(rank.get(top) ?? PURPOSES.length, own < 0 ? PURPOSES.length : own))
  }
  const rankOf = (entry: WalletEntry) => rank.get(entry.path[0] ?? '') ?? PURPOSES.length
  return [...entries].sort((left, right) => rankOf(left) - rankOf(right))
}

/**
 * The wallets grouped by what the money is for (the picker's sections), each group a tree. `byPurpose: false` makes
 * one tree in the callers' order, so a parent shows once with every sub-account under it whatever their purposes.
 */
export function walletTreeGroups(entries: WalletEntry[], byPurpose = true): WalletTreeGroup[] {
  if (!byPurpose) {
    const total = entries.reduce((sum, entry) => decimalAdd(sum, entry.base) ?? sum, '0')
    return entries.length ? [{ purpose: null, total, items: groupItems(everydayFirst(entries)) }] : []
  }
  return PURPOSES.map((purpose) => {
    const mine = entries.filter((entry) => entry.purpose === purpose)
    return {
      purpose,
      total: mine.reduce((sum, entry) => decimalAdd(sum, entry.base) ?? sum, '0'),
      items: groupItems(mine),
    }
  }).filter((group) => group.items.length > 0)
}

/** Whether a line answers the search: its own name or its bound asset, not its parents' names. */
function matches(item: WalletTreeItem, needle: string): boolean {
  return `${item.name} ${item.row?.subtitle ?? ''}`.toLowerCase().includes(needle)
}

/**
 * The lines on screen. Without a search: all but the children of a collapsed parent. With one: the lines that match and
 * the parents above them, so a found sub-account still shows where it lives; collapsing does not hide a match.
 */
export function visibleItems(
  items: WalletTreeItem[],
  collapsed: ReadonlySet<string>,
  search: string,
): WalletTreeItem[] {
  const needle = search.trim().toLowerCase()
  const byKey = new Map(items.map((item) => [item.key, item]))
  if (!needle) {
    const hidden = (item: WalletTreeItem): boolean => {
      const parent = item.parentKey === null ? undefined : byKey.get(item.parentKey)
      return !!parent && (collapsed.has(parent.key) || hidden(parent))
    }
    return items.filter((item) => !hidden(item))
  }
  const keep = new Set<string>()
  for (const item of items) {
    if (!matches(item, needle)) continue
    for (let at: WalletTreeItem | undefined = item; at && !keep.has(at.key); at = byKey.get(at.parentKey ?? '')) {
      keep.add(at.key)
    }
  }
  return items.filter((item) => keep.has(item.key))
}

/** `text` cut into pieces, the ones that match `search` (any case) flagged, to mark what the search found. */
export function highlightParts(text: string, search: string): { text: string; hit: boolean }[] {
  const needle = search.trim().toLowerCase()
  if (!needle) return [{ text, hit: false }]
  const parts: { text: string; hit: boolean }[] = []
  const lower = text.toLowerCase()
  let from = 0
  for (let at = lower.indexOf(needle); at !== -1; at = lower.indexOf(needle, from)) {
    if (at > from) parts.push({ text: text.slice(from, at), hit: false })
    parts.push({ text: text.slice(at, at + needle.length), hit: true })
    from = at + needle.length
  }
  if (from < text.length) parts.push({ text: text.slice(from), hit: false })
  return parts
}
