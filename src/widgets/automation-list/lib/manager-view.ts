import { type AccountAutomation, accountAutomations } from './account-automations'
import { type StandingLine, accountStanding, everyStanding } from './account-standing'
import { type AutomationGroupId, groupAutomations } from './automation-groups'

/** What the automations manager draws for one account, or for all of them (`account` ''). */
export interface ManagerView {
  groups: { id: AutomationGroupId; rows: AccountAutomation[] }[]
  standing: StandingLine[]
  count: number
}

export interface ManagerInput {
  items: MineItem[]
  roots: StoreTreeNode[]
  utilities: UtilityItem[]
  account: string
  handSchemes: ReadonlySet<string>
}

/**
 * The one list of «Автоматизации» (Q128), the same on the automations page and on an account's page: with an
 * `account`, the automations touching it or one of its sub-accounts (a transfer that only arrives counts, a reminder
 * never does) and «Что делает приложение» of that account; without one, everything. Rows are split into the groups.
 */
export function managerView(input: ManagerInput): ManagerView {
  const { items, roots, utilities, account, handSchemes } = input
  const rows = account ? accountAutomations(items, roots, account) : items.map((item) => ({ item, via: null }))
  const standing = account ? accountStanding(roots, utilities, account) : everyStanding(roots, utilities)
  return { groups: groupAutomations(rows, handSchemes), standing, count: rows.length + standing.length }
}
