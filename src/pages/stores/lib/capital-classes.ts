import { liveRoots } from '@/entities/store'
import { isCryptoKind } from '@/shared/lib/store-tree'

/**
 * «Из чего состоит» of «Капитал» (owner, 27.11; Q37): the money by class — everyday money, crypto, property and what
 * is put aside (savings and investments). Crypto wallets, exchanges and property go by kind; the rest by purpose.
 */
export type CapitalClassKey = 'everyday' | 'crypto' | 'property' | 'invest'

export const CAPITAL_CLASS_ORDER: readonly CapitalClassKey[] = ['everyday', 'crypto', 'property', 'invest']

export function capitalClassOf(store: Pick<Store, 'kind' | 'purpose'>): CapitalClassKey {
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
