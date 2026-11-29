/**
 * The rows of «Регулярные» (boards 481915, 1028828): the repeats and the schemes that book money on their own,
 * the subscriptions apart («Подписки · 598 ₽ в месяц»). A subscription is a repeated payment in the category
 * «subscriptions».
 */
export const SUBSCRIPTIONS_CATEGORY = 'subscriptions'

export type RegularMode = 'self' | 'asks' | 'varies'

export interface RegularRow {
  item: MineItem
  /** The repeat behind the row; a scheme has none. */
  automation: Automation | null
  schedule: Schedule | null
  mode: RegularMode
  /** Income green with a plus, a payment with a minus, a move between own wallets plain. */
  flow: 'income' | 'expense' | undefined
  /** The amount differs every time: the sum is shown with «≈». */
  estimated: boolean
  /** Who pays it or whom it pays (Q76): the contact of the repeat's template. */
  contactId: string | null
}

export interface RegularLists {
  regular: RegularRow[]
  subscriptions: RegularRow[]
  /** What the monthly subscriptions take a month, a positive sum. */
  subscriptionsMonthly: number
}

function metaOf(automation: Automation | null) {
  if (!automation) return null
  const draft = automation.template
  const tx =
    'payment' in draft
      ? draft.payment
      : 'topup' in draft
        ? draft.topup
        : 'transfer' in draft
          ? draft.transfer
          : draft.convert
  return tx.meta
}

const categoriesOf = (automation: Automation | null): string[] => metaOf(automation)?.categories ?? []

function flowOf(item: MineItem): RegularRow['flow'] {
  if (item.from_store && item.to_store) return undefined
  return Number(item.amount) > 0 ? 'income' : 'expense'
}

function rowOf(item: MineItem, automation: Automation | null): RegularRow {
  const varies = automation?.amount_mode === 'varies'
  return {
    item,
    automation,
    schedule: automation?.schedule ?? null,
    mode: varies ? 'varies' : item.asks ? 'asks' : 'self',
    flow: flowOf(item),
    estimated: varies,
    contactId: metaOf(automation)?.contact_id ?? null,
  }
}

/** Switched-on repeats and schemes with a sum, by their next date; the subscriptions apart. */
export function regularLists(items: readonly MineItem[], automations: readonly Automation[]): RegularLists {
  const byId = new Map(automations.map((automation) => [automation.id, automation]))
  const rows = items
    .filter(
      (item) =>
        (item.kind === 'repeat' || item.kind === 'scheme') && item.active && !item.notifies && item.amount !== null,
    )
    .map((item) => rowOf(item, item.kind === 'repeat' ? (byId.get(item.id) ?? null) : null))
    .sort((left, right) => (left.item.next_at ?? '~').localeCompare(right.item.next_at ?? '~'))
  const isSubscription = (row: RegularRow) => categoriesOf(row.automation).includes(SUBSCRIPTIONS_CATEGORY)
  const subscriptions = rows.filter(isSubscription)
  const subscriptionsMonthly = subscriptions
    .filter((row) => row.schedule && 'monthly' in row.schedule)
    .reduce((sum, row) => sum + Math.abs(Number(row.item.amount)), 0)
  return { regular: rows.filter((row) => !isSubscription(row)), subscriptions, subscriptionsMonthly }
}
