/**
 * «Итог» of an event (boards 858899, 1014216): the equal share against what everyone paid, and who pays whom drawn as
 * bands from the payers on the left to the receivers on the right. Pure geometry, the SVG only draws it.
 */
import type { TransferRow } from './event-rows'

export interface PaidBar {
  id: string
  /** Paid up to the equal share, as a share of the scale (0–1). */
  base: number
  /** Paid over the equal share (the green part, «это вернут»). */
  over: number
  /** Where the equal share sits on the scale. */
  mark: number
  paid: number
}

/** The bars of «Кто сколько заплатил»: one scale for everyone, the largest of the payments and the equal share. */
export function paidBars(people: { id: string; paid: number }[], perPerson: number): PaidBar[] {
  const scale = Math.max(perPerson, ...people.map((person) => person.paid), 0)
  if (scale <= 0) return people.map((person) => ({ id: person.id, base: 0, over: 0, mark: 0, paid: person.paid }))
  return people.map((person) => ({
    id: person.id,
    base: Math.min(person.paid, perPerson) / scale,
    over: Math.max(person.paid - perPerson, 0) / scale,
    mark: perPerson / scale,
    paid: person.paid,
  }))
}

export interface FlowNode {
  id: string
  amount: number
  y: number
  height: number
}

export interface FlowBand {
  from: string
  to: string
  /** Top and bottom of the band at the left and at the right edge. */
  leftTop: number
  leftBottom: number
  rightTop: number
  rightBottom: number
}

export interface FlowLayout {
  left: FlowNode[]
  right: FlowNode[]
  bands: FlowBand[]
}

function stack(totals: Map<string, number>, total: number, height: number, gap: number): FlowNode[] {
  const room = Math.max(height - gap * Math.max(totals.size - 1, 0), 0)
  let top = 0
  return [...totals].map(([id, amount]) => {
    const node = { id, amount, y: top, height: total ? (amount / total) * room : 0 }
    top += node.height + gap
    return node
  })
}

/** «Кто кому переводит»: payers stacked on the left, receivers on the right, a band per payment, all in `height` px. */
export function flowLayout(rows: TransferRow[], height: number, gap = 4): FlowLayout {
  const outgoing = new Map<string, number>()
  const incoming = new Map<string, number>()
  for (const row of rows) {
    outgoing.set(row.from, (outgoing.get(row.from) ?? 0) + row.amount)
    incoming.set(row.to, (incoming.get(row.to) ?? 0) + row.amount)
  }
  const total = rows.reduce((sum, row) => sum + row.amount, 0)
  const left = stack(outgoing, total, height, gap)
  const right = stack(incoming, total, height, gap)
  const leftUsed = new Map(left.map((node) => [node.id, node.y]))
  const rightUsed = new Map(right.map((node) => [node.id, node.y]))
  const scaleOf = (nodes: FlowNode[], id: string) => {
    const node = nodes.find((entry) => entry.id === id)
    return node?.amount ? node.height / node.amount : 0
  }
  const bands = rows.map((row) => {
    const leftTop = leftUsed.get(row.from) ?? 0
    const rightTop = rightUsed.get(row.to) ?? 0
    const leftBottom = leftTop + row.amount * scaleOf(left, row.from)
    const rightBottom = rightTop + row.amount * scaleOf(right, row.to)
    leftUsed.set(row.from, leftBottom)
    rightUsed.set(row.to, rightBottom)
    return { from: row.from, to: row.to, leftTop, leftBottom, rightTop, rightBottom }
  })
  return { left, right, bands }
}
