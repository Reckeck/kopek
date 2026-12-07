import { isRentedProperty, liveRoots } from '@/entities/store'
import { isCryptoKind } from '@/shared/lib/store-tree'

/**
 * «Из чего состоит» of «Капитал» (owner, 27.11; Q37): the money by class — everyday money, crypto, property and what
 * is put aside (savings and investments). Crypto wallets, exchanges and property go by kind; the rest by purpose. A
 * business account (ADR 07, board «Accounts — business») is «Деловые», first: its money is the user's, kept apart.
 */
export type CapitalClassKey = 'business' | 'everyday' | 'crypto' | 'property' | 'invest' | 'debts'

/** Loans come last: «Долги» is what is owed, after everything that is owned. */
export const CAPITAL_CLASS_ORDER: readonly CapitalClassKey[] = [
  'business',
  'everyday',
  'crypto',
  'property',
  'invest',
  'debts',
]

/** What «Из чего состоит» can hold open: a class, or the archive under them (closed unless asked for). */
export type CapitalOpenKey = CapitalClassKey | 'archive'
export const CAPITAL_OPEN_KEYS: readonly CapitalOpenKey[] = [...CAPITAL_CLASS_ORDER, 'archive']

export function capitalClassOf(store: Pick<Store, 'kind' | 'purpose' | 'business'>): CapitalClassKey {
  if (store.business) return 'business'
  // A loan is a debt whatever group it was given: inside «Повседневные» it made that sum read wrong.
  if (store.kind === 'liability') return 'debts'
  if (isCryptoKind(store.kind)) return 'crypto'
  if (store.kind === 'property') return 'property'
  return store.purpose === 'savings' || store.purpose === 'investment' ? 'invest' : 'everyday'
}

export interface CapitalClass {
  key: CapitalClassKey
  /** The live top-level accounts of the class. */
  nodes: StoreTreeNode[]
  /** Their sum in the base currency, sub-accounts included. */
  total: number
  /** Percent of the positive classes together; 0 for a class that owes more than it holds. */
  pct: number
}

/** The classes in their fixed order; a class with no account is left out. */
export function capitalClasses(roots: StoreTreeNode[]): CapitalClass[] {
  const live = liveRoots(roots)
  const classes = CAPITAL_CLASS_ORDER.map((key) => {
    const nodes = live.filter((node) => capitalClassOf(node.store) === key)
    return { key, nodes, total: nodes.reduce((sum, node) => sum + Number(node.subtree_base), 0), pct: 0 }
  }).filter((entry) => entry.nodes.length > 0)
  const owned = classes.reduce((sum, entry) => sum + Math.max(0, entry.total), 0)
  return classes.map((entry) => ({ ...entry, pct: owned > 0 ? (Math.max(0, entry.total) / owned) * 100 : 0 }))
}

/** A rented home is not an asset (Q100): the property class lists what is owned first, the rented under «Снимаю». */
export function splitRented(nodes: readonly StoreTreeNode[]): { owned: StoreTreeNode[]; rented: StoreTreeNode[] } {
  return {
    owned: nodes.filter((node) => !isRentedProperty(node.store.property)),
    rented: nodes.filter((node) => isRentedProperty(node.store.property)),
  }
}

/**
 * «Архив» of «Капитал»: the archived top-level accounts, property apart from the rest, each by name. Archived
 * sub-accounts of a live account stay on its page (Q132). Nothing here counts in a sum or a share.
 */
export function archivedRoots(roots: readonly StoreTreeNode[]): {
  accounts: StoreTreeNode[]
  property: StoreTreeNode[]
} {
  const archived = roots
    .filter((node) => node.store.archived)
    .sort((left, right) => left.store.name.localeCompare(right.store.name))
  return {
    accounts: archived.filter((node) => node.store.kind !== 'property'),
    property: archived.filter((node) => node.store.kind === 'property'),
  }
}

/** One line of an opened class: an account, its sub-accounts under it one step in. */
export interface ClassLine {
  node: StoreTreeNode
  depth: number
}

/** The accounts of a class as a tree in reading order, archived sub-accounts left out. */
export function classLines(nodes: readonly StoreTreeNode[], depth = 0): ClassLine[] {
  return nodes
    .filter((node) => !node.store.archived)
    .flatMap((node) => [{ node, depth }, ...classLines(node.children, depth + 1)])
}

export interface CapitalChange {
  amount: number
  /** Against the start; `null` when the start is zero or tiny (a class that grew from almost nothing reads «+5 680 %»). */
  pct: number | null
}

/** A percentage only while it says something: from a zero or tiny start it is noise. */
function changePct(amount: number, start: number): number | null {
  if (start === 0) return null
  const pct = (amount / Math.abs(start)) * 100
  return Math.abs(pct) >= 1000 ? null : pct
}

/**
 * The change of a scoped capital report over the chart's window: its last point against its point at `fromMonth`
 * (`YYYY-MM`, the window's first month; nothing then reads as zero). `null` without points or a window.
 */
export function changeSince(points: readonly NetworthPoint[], fromMonth: string | undefined): CapitalChange | null {
  if (!fromMonth || !points.length) return null
  const sorted = [...points].sort((left, right) => left.month.localeCompare(right.month))
  const start = Number(sorted.find((point) => point.month.slice(0, 7) === fromMonth)?.net ?? 0)
  const amount = Number(sorted.at(-1)?.net ?? 0) - start
  return { amount, pct: changePct(amount, start) }
}

/** The change over the chart's months: the last value against the first. */
export function changeOver(months: readonly { value: number }[]): CapitalChange | null {
  if (months.length < 2) return null
  const start = months[0].value
  const amount = (months.at(-1)?.value ?? start) - start
  return { amount, pct: changePct(amount, start) }
}

/** The root account each account sits under, by id: a sub-account's class is its root's. */
function rootsById(roots: readonly StoreTreeNode[]): Map<string, StoreTreeNode> {
  const out = new Map<string, StoreTreeNode>()
  const walk = (node: StoreTreeNode, root: StoreTreeNode) => {
    out.set(node.store.id, root)
    for (const child of node.children) walk(child, root)
  }
  for (const root of roots) walk(root, root)
  return out
}

/**
 * «В пути» of «Капитал» (board «Portfolio — in transit», v34-q2): own money between own accounts leaves its source's
 * class for a line of its own, so the capital stays the same. The shares are split again with the line among them.
 */
export function withTransit(
  classes: readonly CapitalClass[],
  roots: readonly StoreTreeNode[],
  outgoing: readonly Pick<StoreInTransit, 'store_id' | 'outgoing_base'>[],
): { classes: CapitalClass[]; transit: number; transitPct: number } {
  const byId = rootsById(roots)
  const moved = new Map<CapitalClassKey, number>()
  let transit = 0
  for (const row of outgoing) {
    const root = byId.get(row.store_id)
    const value = Number(row.outgoing_base)
    if (!root || !value) continue
    const key = capitalClassOf(root.store)
    moved.set(key, (moved.get(key) ?? 0) + value)
    transit += value
  }
  const shifted = classes.map((entry) => ({ ...entry, total: entry.total - (moved.get(entry.key) ?? 0) }))
  const owned = shifted.reduce((sum, entry) => sum + Math.max(0, entry.total), 0) + transit
  const pct = (value: number) => (owned > 0 ? (Math.max(0, value) / owned) * 100 : 0)
  return {
    classes: shifted.map((entry) => ({ ...entry, pct: pct(entry.total) })),
    transit,
    transitPct: pct(transit),
  }
}
