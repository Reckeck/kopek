import { computed } from 'vue'

import { useTxMenu, useTxMenuOwned } from '@/shared/lib/tx-menu'

/**
 * The right-click menu (on touch, the long-press sheet) of a row that opens its operation: the shell's operation
 * menu. Off in a list that owns one menu over its rows, on a row that opens nothing, and without a shell (tests).
 */
export function useRowOperationMenu(tx: () => Transaction, openable: () => boolean) {
  const menu = useTxMenu()
  const owned = useTxMenuOwned()
  const off = computed(() => owned || !menu || !openable())
  const actions = () => (menu ? menu(tx()) : [])
  /** What the long-press sheet names: the row's title and its line. */
  const sheet = (title: string, line: string) => ({ title, description: line })
  return { off, actions, sheet }
}
