import { txIsMove, txKind, txMeta, txPrincipalLegs } from '@/shared/lib/transactions'

import { type ChainView, chainView } from './chain'

/** One existing chain as a row of the «Добавить в цепочку…» picker (Q79). */
export interface ChainChoice {
  flowId: string
  /** `Обмен ₽ → USDT`, `Связанные операции · 3`. */
  title: string
  /** `Перевод → Обмен · 3 операции · 12 ноября`. */
  line: string
  endedAt: string
}

/** The words a choice is told in: the caller's locale. */
export interface ChainChoiceWords {
  title: (view: ChainView) => string
  /** `Перевод`, `Обмен`. */
  kindNoun: (kind: TxKind) => string
  /** `3 операции`. */
  count: (count: number) => string
  /** `12 ноября`, `вчера`. */
  day: (stamp: string) => string
}

/** How many kinds the line names before it ends with `…`. */
const KINDS_SHOWN = 3

/** The kinds of the links in order, a run of the same kind named once: `Перевод → Обмен`. */
export function chainKinds(flow: FlowSummary, kindNoun: (kind: TxKind) => string): string {
  const kinds: TxKind[] = []
  for (const link of flow.links) {
    const kind = txIsMove(link.tx) ? 'transfer' : txKind(link.tx)
    if (kinds.at(-1) !== kind) kinds.push(kind)
  }
  const names = kinds.slice(0, KINDS_SHOWN).map(kindNoun)
  return kinds.length > KINDS_SHOWN ? `${names.join(' → ')} → …` : names.join(' → ')
}

/** Lower case, no spaces or separators inside numbers: `10 000,5` and `10000.5` find each other. */
function normalized(text: string): string {
  return text
    .toLowerCase()
    .replace(/(\d)[\s  ]+(?=\d)/g, '$1')
    .replace(/(\d),(?=\d)/g, '$1.')
}

/** What a chain can be found by: its title, its line, every link's comment and sums. */
function haystack(flow: FlowSummary, choice: ChainChoice): string {
  const parts = [choice.title, choice.line]
  for (const link of flow.links) {
    parts.push(txMeta(link.tx).comment ?? '')
    for (const leg of txPrincipalLegs(link.tx)) parts.push(String(Math.abs(Number(leg.amount))), leg.asset.symbol)
  }
  return normalized(parts.join(' '))
}

/**
 * The chains to offer (Q79): newest first, without `except` (the one the operation is already in), narrowed by `search`
 * over the name, the steps, the date, the comments and the sums.
 */
export function chainChoices(
  flows: FlowSummary[],
  words: ChainChoiceWords,
  options: { search?: string; except?: string | null } = {},
): ChainChoice[] {
  const wanted = normalized(options.search?.trim() ?? '')
    .split(/\s+/)
    .filter(Boolean)
  return flows
    .filter((flow) => flow.flow_id !== options.except && flow.links.length > 0)
    .map((flow) => {
      const choice: ChainChoice = {
        flowId: flow.flow_id,
        title: words.title(chainView(flow)),
        line: [chainKinds(flow, words.kindNoun), words.count(flow.links.length), words.day(flow.ended_at)].join(' · '),
        endedAt: flow.ended_at,
      }
      return { choice, text: haystack(flow, choice) }
    })
    .filter(({ text }) => wanted.every((word) => text.includes(word)))
    .map(({ choice }) => choice)
    .sort((left, right) => right.endedAt.localeCompare(left.endedAt))
}

/** `YYYY-MM-DD` `days` around a chain's first and last link: where its missing steps most likely are. */
export function chainNearDays(flow: FlowSummary, days = 7): { from: string; to: string } {
  const shift = (stamp: string, by: number) => {
    const at = new Date(stamp)
    at.setDate(at.getDate() + by)
    const month = String(at.getMonth() + 1).padStart(2, '0')
    const day = String(at.getDate()).padStart(2, '0')
    return `${at.getFullYear()}-${month}-${day}`
  }
  return { from: shift(flow.started_at, -days), to: shift(flow.ended_at, days) }
}
