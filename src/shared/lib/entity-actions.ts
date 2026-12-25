import { type Component, ref } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import {
  Bell,
  Calculator,
  CalendarClock,
  ExternalLink,
  Gauge,
  ListFilter,
  Pencil,
  Search,
  Target,
  Workflow as WorkflowIcon,
} from 'lucide-vue-next'

import { assetSearchText } from './asset-ref'
import type { AreaId } from './areas'
import { hereBackQuery } from './drill'
import { entityPage } from './entity-link'
import { similarLocation, txId, txStoreId } from './transactions'
import { txDetailsTx } from './tx-details'
import { openCalculator } from './tools'
import { emptyTxFilter, storeTxFilter, txFilterToQuery } from './tx-filter'

/** The dialogs a card can open with the entity filled in. */
export type EntityDialogKind = 'goal' | 'budget' | 'alert'

export interface EntityDialogRequest {
  dialog: EntityDialogKind
  target: EntityRef
  /** What the card shows as its name: an asset's ticker for a new alert. */
  title: string
}

export interface EntityAction {
  id: string
  icon: Component
  /** An i18n key under `entity.action.*`. */
  labelKey: string
  /** A navigation; a card closes behind it. */
  to?: (target: EntityRef) => RouteLocationRaw
  /** An action in place (the calculator's dialog over the card). */
  run?: (target: EntityRef) => void
  /** A dialog the shell opens over the card. */
  dialog?: EntityDialogKind
  /** The area that offers this action: the menu leaves it out while the area is off (spec app-levels D2: an entry to create). */
  area?: AreaId
  /** True when the action makes no sense for this entity (the menu leaves it out). */
  hidden?: (target: EntityRef) => boolean
}

/** The list of operations; it offers «← <this screen>» back to where the card was opened. */
const transactions = (filter: TxFilter): RouteLocationRaw => ({
  name: 'money-operations',
  query: { ...txFilterToQuery(filter), ...hereBackQuery() },
})

const operations = (filter: (id: string) => TxFilter, labelKey = 'entity.action.operations'): EntityAction => ({
  id: 'operations',
  icon: ListFilter,
  labelKey,
  to: (target) => transactions(filter(target.id)),
})

const page = (labelKey: string, to: (target: EntityRef) => RouteLocationRaw): EntityAction => ({
  id: 'page',
  icon: ExternalLink,
  labelKey,
  to,
})

/** `?focus=` lights the entity's row in the list it leads to (`useFocusRow`). */
const focusPage = (labelKey: string, name: string, icon?: Component): EntityAction => ({
  ...page(labelKey, (target) => ({ name, query: { focus: target.id } })),
  ...(icon ? { icon } : {}),
})

/** The operation the card cache holds, if it is this one: a link's menu has only the id. */
const cachedTx = (target: EntityRef): Transaction | null => {
  const tx = txDetailsTx.value
  return tx && txId(tx) === target.id ? tx : null
}

/**
 * Category in `Spending` for the month: the same jump as Ctrl K (Paths 2 · 8) — the category's month page (Q36 left the
 * Budget page no category filter); a month other than the running one rides as `?month=`.
 */
export function spendingOfCategory(category: string, month = new Date().toISOString().slice(0, 7)): RouteLocationRaw {
  const running = new Date().toISOString().slice(0, 7)
  return { name: 'money-category', params: { key: category }, query: month === running ? {} : { month } }
}

/**
 * What can be done with each kind of entity, in one place: the card, a link's
 * menu and (later) the palette show the same list. «Create related» opens a
 * dialog with the entity already chosen.
 */
const ACTIONS: Record<EntityKind, EntityAction[]> = {
  store: [
    page('entity.action.openWallet', (target) => ({ name: 'wallet', params: { id: target.id } })),
    operations((id) => storeTxFilter(id)),
    { id: 'new-goal', icon: Target, labelKey: 'entity.action.newGoal', dialog: 'goal' },
  ],
  tx: [
    {
      id: 'open-wallet',
      icon: ExternalLink,
      labelKey: 'entity.action.openWallet',
      to: (target) =>
        entityPage({ kind: 'store', id: txStoreId(cachedTx(target) as Transaction) }) ?? { name: 'money-wealth' },
      hidden: (target) => !cachedTx(target),
    },
    {
      id: 'similar',
      icon: Search,
      labelKey: 'tx.menu.similar',
      to: (target) => similarLocation(cachedTx(target) as Transaction) ?? { name: 'money-operations' },
      hidden: (target) => {
        const tx = cachedTx(target)
        return !tx || !similarLocation(tx)
      },
    },
  ],
  category: [
    operations((id) => emptyTxFilter({ category: id })),
    page('entity.action.openSpending', (target) => spendingOfCategory(target.id)),
    // Its rules and subcategories live in its panel on «Категории» (LINKS-AUDIT §5: the rules had no way in from a category).
    {
      ...page('entity.action.openCategorySettings', (target) => ({
        name: 'money-categories',
        query: { category: target.id },
      })),
      id: 'settings',
    },
    { id: 'new-budget', icon: Gauge, labelKey: 'entity.action.newBudget', dialog: 'budget' },
    page('entity.action.openBudgets', () => ({ name: 'money' })),
  ],
  contact: [
    operations((id) => emptyTxFilter({ contact_id: id })),
    page('entity.action.openContact', (target) => ({ name: 'contacts', query: { contact: target.id } })),
  ],
  goal: [focusPage('entity.action.openGoals', 'money')],
  scenario: [
    {
      id: 'calculator',
      icon: Calculator,
      labelKey: 'entity.action.openCalculator',
      run: (target) => openCalculator(target.id),
    },
  ],
  budget: [focusPage('entity.action.openBudgets', 'money')],
  automation: [
    {
      id: 'edit',
      icon: Pencil,
      labelKey: 'entity.action.edit',
      to: (target) => ({ name: 'automations', query: { edit: target.id } }),
    },
  ],
  workflow: [
    {
      id: 'editor',
      icon: WorkflowIcon,
      labelKey: 'entity.action.openEditor',
      to: (target) => ({ name: 'workflow-edit', params: { id: target.id } }),
    },
  ],
  reminder: [
    {
      ...page('entity.action.openReminders', (target) => ({
        name: 'notifications',
        query: { view: 'reminders', focus: target.id },
      })),
      icon: CalendarClock,
    },
  ],
  alert: [
    page('entity.action.openAlerts', (target) => ({
      name: 'notifications',
      query: { view: 'alerts', focus: target.id },
    })),
  ],
  asset: [
    operations((id) => emptyTxFilter({ text: assetSearchText(id) }), 'entity.action.assetOperations'),
    { id: 'new-alert', icon: Bell, labelKey: 'entity.action.newAlert', dialog: 'alert', area: 'advanced' },
    page('entity.action.openAlerts', () => ({ name: 'notifications', query: { view: 'alerts' } })),
  ],
  defi_position: [page('entity.action.openPositions', () => ({ name: 'crypto-positions' }))],
  document: [page('entity.action.openDocument', (target) => ({ name: 'document', params: { id: target.id } }))],
  utility_item: [],
  product: [],
}

export function entityActions(kind: EntityKind): EntityAction[] {
  return ACTIONS[kind] ?? []
}

/** The dialog the shell should open; one at a time, over the cards. */
export const entityDialog = ref<EntityDialogRequest | null>(null)

export function requestEntityDialog(request: EntityDialogRequest) {
  entityDialog.value = request
}
