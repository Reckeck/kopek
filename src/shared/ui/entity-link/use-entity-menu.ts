import { useI18n } from 'vue-i18n'
import { ExternalLink } from 'lucide-vue-next'

import { entityActions } from '@/shared/lib/entity-actions'
import { entityPage, useEntityNav } from '@/shared/lib/entity-link'
import type { UiAction } from '@/shared/ui/context-menu'

import { useEntityActions } from './use-entity-actions'

/** True when a registry action of the kind already leads to the entity's own page (a wallet's «Открыть кошелёк»). */
function leadsToPage(target: EntityRef): boolean {
  const page = entityPage(target)
  if (!page) return false
  const key = JSON.stringify(page)
  return entityActions(target.kind).some((action) => action.to && JSON.stringify(action.to(target)) === key)
}

/** A group after another: a separator above its first item. */
const separate = (group: UiAction[], after: boolean): UiAction[] =>
  group.map((action, index) => (index === 0 && after ? { ...action, separated: true } : action))

/** «Открыть», the row's own, the card's (a separator above), the destructive ones (the row's, the card's) last (a separator above). */
export function orderEntityMenu(open: UiAction[], rowActions: UiAction[], card: UiAction[]): UiAction[] {
  const own = rowActions.filter((action) => !action.destructive)
  const ordinary = card.filter((action) => !action.destructive)
  const last = [...rowActions, ...card].filter((action) => action.destructive)
  return [...open, ...own, ...separate(ordinary, own.length > 0), ...separate(last, true)]
}

export interface EntityMenuExtras {
  /** The row's own actions (its «⋯»: edit, on/off, delete…), before the card's. */
  actions?: UiAction[]
  /** What «Открыть» does when the row's click leads elsewhere than the card (a limit's row opens its category's month). */
  open?: () => void
}

/**
 * The menu of a row or card that stands for an entity (owner, 27.11): «Открыть» (its page or its card), the row's
 * own («⋯») ones, then the same actions as its card (`useEntityActions`, with the pin); a destructive one goes last.
 * One builder for every kind, so the right click shows the same list everywhere; `EntityMenu` / `RowMenu` take it.
 */
export function useEntityMenu() {
  const { t } = useI18n()
  const nav = useEntityNav()
  const actionsOf = useEntityActions()
  return (target: EntityRef, title: string, extras: EntityMenuExtras = {}): UiAction[] => {
    const run = extras.open ?? (() => nav.open(target, 'swap'))
    const open: UiAction[] =
      !extras.open && leadsToPage(target) ? [] : [{ id: 'open', label: t('actions.open'), icon: ExternalLink, run }]
    return orderEntityMenu(open, extras.actions ?? [], actionsOf(target, title))
  }
}
