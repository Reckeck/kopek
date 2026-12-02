import { useI18n } from 'vue-i18n'
import { ArrowLeftRight, Link2, Unlink } from 'lucide-vue-next'

import { useAreas } from '@/shared/lib/areas'
import { openChainPick } from '@/shared/lib/chain-attach'
import { txMeta } from '@/shared/lib/transactions'
import { openTxChain } from '@/shared/lib/tx-details'
import type { UiAction } from '@/shared/ui/context-menu'

import { useChainChange } from './use-chain-change'

/**
 * The chain items of an operation's menus (Q79): outside a chain «Добавить в цепочку…»; inside one «Открыть цепочку»,
 * «Перенести в другую цепочку…», «Убрать из цепочки». Starting a chain is the advanced level's; an operation already
 * in one keeps its items (D2). The card's «⋯» and the row's right click share them.
 */
export function useChainActions(onDone?: () => void): (tx: Transaction) => UiAction[] {
  const { t } = useI18n()
  const { leaveChain } = useChainChange(onDone)
  const areas = useAreas()
  return (tx) => {
    const flowId = txMeta(tx).flow_id
    const pick = () => openChainPick([tx], { reveal: true })
    if (!flowId)
      return [
        {
          id: 'chain-add',
          label: t('chainAttach.add'),
          icon: Link2,
          opens: true,
          hidden: !areas.on.value.advanced,
          run: pick,
        },
      ]
    return [
      { id: 'chain-open', label: t('chainAttach.open'), icon: ArrowLeftRight, run: () => openTxChain(tx, flowId) },
      { id: 'chain-move', label: t('chainAttach.move'), icon: Link2, opens: true, run: pick },
      { id: 'chain-remove', label: t('chainAttach.remove'), icon: Unlink, run: () => leaveChain([tx]) },
    ]
  }
}
