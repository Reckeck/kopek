import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { Copy, Eye, Link, Pencil, Search, Trash2 } from 'lucide-vue-next'

import { txEditRequest, txRepeatRequest } from '@/features/transaction-create'
import { useTxDelete } from '@/features/transaction-delete'
import type { UiAction } from '@/shared/ui/context-menu'
import { openQuickAdd } from '@/shared/lib/quick-add'
import { similarLocation } from '@/shared/lib/transactions'
import { openTxDetails } from '@/shared/lib/tx-details'

export interface TxRowMenuOptions {
  /** «Связать с…»: the list starts picking with this row, the bar's «Связать» links the pick. */
  pick?: (tx: Transaction) => void
}

/**
 * The right-click menu of an operations row (board 373653): the same actions as the operation's
 * card — a glance, «Изменить», «Повторить» — then «Похожие операции», «Связать с…» and the delete
 * last, in red, which asks nothing: the toast offers «Отменить» (board 373011).
 */
export function useTxRowMenu(options: TxRowMenuOptions = {}): (tx: Transaction) => UiAction[] {
  const { t } = useI18n()
  const router = useRouter()
  const remove = useTxDelete()

  return (tx) => {
    const edit = txEditRequest(tx)
    const repeat = txRepeatRequest(tx)
    const similar = similarLocation(tx)
    return [
      { id: 'glance', label: t('tx.menu.glance'), icon: Eye, run: () => openTxDetails(tx) },
      {
        id: 'edit',
        label: t('tx.menu.edit'),
        icon: Pencil,
        disabled: edit ? false : t('opCard.cannotEdit'),
        run: () => edit && openQuickAdd(edit),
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
      { id: 'link', label: t('tx.menu.linkWith'), icon: Link, hidden: !options.pick, run: () => options.pick?.(tx) },
      { id: 'delete', label: t('tx.menu.delete'), icon: Trash2, destructive: true, run: () => remove.mutate(tx) },
    ]
  }
}
