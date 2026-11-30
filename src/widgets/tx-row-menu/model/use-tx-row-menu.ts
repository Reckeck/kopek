import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { Copy, Eye, Link, Pencil, Search, Trash2 } from 'lucide-vue-next'

import { useChainActions } from '@/features/chain-attach'
import { runTxEdit, txEditPlan, txRepeatRequest } from '@/features/transaction-create'
import { useTxDelete } from '@/features/transaction-delete'
import type { UiAction } from '@/shared/ui/context-menu'
import { openQuickAdd } from '@/shared/lib/quick-add'
import { similarLocation, txMeta } from '@/shared/lib/transactions'
import { openTxDetails } from '@/shared/lib/tx-details'

import { useCopyAmountAction } from '@/shared/ui/row-menu'

import { txCopyAmount } from '../lib/copy-amount'

export interface TxRowMenuOptions {
  /** «Связать с…»: the list starts picking with this row, the bar's «Связать» links the pick. */
  pick?: (tx: Transaction) => void
}

/**
 * The right-click menu of an operations row (board 373653): the same actions as the operation's
 * card — a glance, «Изменить», «Повторить» — then «Похожие операции», «Копировать сумму», «Связать с…», the chain items
 * (Q79: «Добавить в цепочку…», or «Открыть цепочку» · «Перенести…» · «Убрать из цепочки») and the delete last, in red,
 * which asks nothing: the toast offers «Отменить» (board 373011).
 */
export function useTxRowMenu(options: TxRowMenuOptions = {}): (tx: Transaction) => UiAction[] {
  const { t } = useI18n()
  const router = useRouter()
  const remove = useTxDelete()
  const copyAmount = useCopyAmountAction()
  const chainActions = useChainActions()

  return (tx) => {
    const edit = txEditPlan(tx)
    const repeat = txRepeatRequest(tx)
    const similar = similarLocation(tx)
    const copy = txCopyAmount(tx)
    return [
      { id: 'glance', label: t('tx.menu.glance'), icon: Eye, run: () => openTxDetails(tx) },
      {
        id: 'edit',
        label: t(edit.type === 'reconcile' ? 'tx.menu.editReconcile' : 'tx.menu.edit'),
        icon: Pencil,
        disabled: edit.type === 'blocked' ? t(edit.reason) : false,
        run: () => runTxEdit(edit),
      },
      {
        id: 'repeat',
        label: t('tx.menu.repeat'),
        icon: Copy,
        hidden: !repeat,
        run: () => repeat && openQuickAdd(repeat),
      },
      {
        id: 'similar',
        label: t('tx.menu.similar'),
        icon: Search,
        hidden: !similar,
        run: () => similar && void router.push(similar),
      },
      {
        ...copyAmount(copy?.amount ?? 0, {
          currency: copy?.currency,
          decimals: Number.isInteger(Number(copy?.amount)) ? 0 : undefined,
        }),
        hidden: !copy,
      },
      { id: 'link', label: t('tx.menu.linkWith'), icon: Link, hidden: !options.pick, run: () => options.pick?.(tx) },
      ...chainActions(tx),
      {
        id: 'delete',
        label: t('tx.menu.delete'),
        icon: Trash2,
        destructive: true,
        // A transfer of an income's distribution goes only through «Изменить раскладку» (spec B8).
        disabled: txMeta(tx).income_ref ? t('distribution.error.linkedToIncome') : false,
        run: () => remove.mutate(tx),
      },
    ]
  }
}
