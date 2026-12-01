import { useI18n } from 'vue-i18n'
import { History, Play, Power, PowerOff } from 'lucide-vue-next'

import { useRunAutomation } from '@/features/automation-edit'
import { useWorkflowActions } from '@/features/workflow-manage'
import type { UiAction } from '@/shared/ui/context-menu'

import { useMine } from './use-mine'

/** The entity a row of «Мои правила» stands for: a scheme and a repeat are automations. */
export function mineEntity(item: MineItem): EntityRef {
  if (item.kind === 'reminder') return { kind: 'reminder', id: item.id }
  if (item.kind === 'alert') return { kind: 'alert', id: item.id }
  return { kind: 'automation', id: item.id }
}

/**
 * A row's own actions for its right click (owner, 27.11), next to its card's: switch it on or off, as its switch
 * does, and run a scheme or a repeat now, as its card does (a repeat books its operation at once: `run_automation`). Deleting asks first, so it stays in the card.
 * `backdate` (a list that hosts the dialog) adds «Задним числом…» (Q62, Q88).
 */
export function useMineMenu(backdate?: (item: MineItem) => void) {
  const { t } = useI18n()
  const { setActive } = useMine()
  const workflows = useWorkflowActions()
  const runAutomation = useRunAutomation()
  return (item: MineItem): UiAction[] => [
    {
      id: 'toggle',
      label: t(item.active ? 'contextMenu.turnOff' : 'contextMenu.turnOn'),
      icon: item.active ? PowerOff : Power,
      run: () => setActive(item, !item.active),
    },
    {
      id: 'run',
      label: t('automationCard.runNow'),
      icon: Play,
      hidden: item.kind === 'reminder' || item.kind === 'alert',
      run: () => (item.kind === 'repeat' ? runAutomation.mutate(item.id) : workflows.runNow.mutate({ id: item.id })),
    },
    {
      id: 'backdate',
      label: t('backdate.menu'),
      icon: History,
      hidden: !backdate || item.kind === 'reminder' || item.kind === 'alert',
      run: () => backdate?.(item),
    },
  ]
}
