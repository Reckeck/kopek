import { type ComputedRef, type Ref, computed, ref } from 'vue'
import { useEventListener } from '@vueuse/core'

import { provideTxMenuOwner, useTxMenu } from '@/shared/lib/tx-menu'

import type { ListEntry } from '../../lib/list-entry'
import type { TransactionsListProps } from './transactions-list.types'

/**
 * One right-click menu over the whole list: the row under the pointer says which operation, or which card purchase
 * (its own short menu, `purchaseMenu`). Without a menu of its own the list takes the shell's operation menu; `null`
 * turns it off.
 */
export function useListMenu(
  props: TransactionsListProps,
  root: Ref<HTMLElement | null>,
  entries: ComputedRef<readonly ListEntry[]>,
  coarse: Ref<boolean>,
) {
  const shellMenu = useTxMenu()
  const rowMenu = computed(() => (props.rowMenu === undefined ? shellMenu : props.rowMenu))
  provideTxMenuOwner()
  const menuTx = ref<Transaction | null>(null)
  const menuPurchase = ref<CardPurchaseRow | null>(null)
  const menuActions = computed(() => {
    if (menuPurchase.value) return props.purchaseMenu?.(menuPurchase.value) ?? []
    return menuTx.value && rowMenu.value ? rowMenu.value(menuTx.value) : []
  })
  useEventListener(
    root,
    'contextmenu',
    (event: MouseEvent) => {
      const id = (event.target as Element | null)?.closest<HTMLElement>('[data-tx-row]')?.dataset.txRow
      const entry = id ? entries.value.find((each) => each.id === id) : undefined
      menuPurchase.value = entry?.kind === 'purchase' && !coarse.value ? entry.purchase : null
      if (menuPurchase.value) return
      const tx = entry?.kind === 'tx' ? entry.tx : undefined
      if (!tx || coarse.value) {
        // Outside a row (a day header) nothing to act on; a finger holds for the pick instead.
        if (rowMenu.value) event.preventDefault()
        event.stopPropagation()
        return
      }
      menuTx.value = tx
    },
    { capture: true },
  )
  return { rowMenu, menuActions }
}
