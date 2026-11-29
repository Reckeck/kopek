import { type InjectionKey, inject, provide } from 'vue'

import type { UiAction } from '@/shared/ui/context-menu'

/** The actions of one operation: «Быстрый взгляд», «Изменить», «Повторить», «Похожие», delete with undo. */
export type TxMenu = (tx: Transaction) => UiAction[]

const TX_MENU: InjectionKey<TxMenu> = Symbol('tx-menu')
const TX_MENU_OWNED: InjectionKey<boolean> = Symbol('tx-menu-owned')

/**
 * The operation menu is built where the features are (a widget), every row of every list of operations shows it:
 * the shell hands it down once, the same way as the glances (`tx-glances`).
 */
export function provideTxMenu(menu: TxMenu): void {
  provide(TX_MENU, menu)
}

export function useTxMenu(): TxMenu | null {
  return inject(TX_MENU, null)
}

/** A list that opens one menu over all its rows (`TransactionsList`): its rows do not open one of their own. */
export function provideTxMenuOwner(): void {
  provide(TX_MENU_OWNED, true)
}

export function useTxMenuOwned(): boolean {
  return inject(TX_MENU_OWNED, false)
}
