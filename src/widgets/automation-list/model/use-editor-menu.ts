import { type Ref, computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { FlaskConical, Trash2 } from 'lucide-vue-next'

import { defaultFrom, localInputToIso, useMissed } from '@/features/automation-backdate'
import type { UiAction } from '@/shared/ui/context-menu'

import { useMine } from './use-mine'
import { useMineMenu } from './use-mine-menu'

/** The rows whose runs can be checked on the past and booked backdated: a repeat and a scheme. */
const runs = (item: MineItem) => item.kind === 'repeat' || item.kind === 'scheme'

/**
 * The «⋯» of an existing automation's editor (Q129: everything the old card offered): on/off and «Запустить сейчас»
 * as a row's menu, «Проверить» (the check on the past), «Задним числом (N)» (Q88: a repeat's missed days since the 1st
 * two months ago), «Удалить» (`remove`, the form's own removal with its undo). The two dialogs open by `checkOpen`
 * and `backdateOpen`; `enable` is the check's «Включить» for a switched-off one.
 */
export function useEditorMenu(item: Ref<MineItem | null>, remove: () => void) {
  const { t } = useI18n()
  const { setActive } = useMine()
  const checkOpen = ref(false)
  const backdateOpen = ref(false)
  const menuOf = useMineMenu(() => (backdateOpen.value = true))
  const repeatId = computed(() => (item.value?.kind === 'repeat' ? item.value.id : null))
  const missed = useMissed(repeatId, localInputToIso(defaultFrom(new Date())))
  const missedCount = computed(() =>
    repeatId.value ? (missed.data.value?.filter((day) => !day.skipped).length ?? 0) : 0,
  )

  const menu = computed<UiAction[]>(() => {
    const now = item.value
    if (!now) return []
    const own = menuOf(now).map((action) =>
      action.id === 'backdate' && missedCount.value
        ? { ...action, label: t('backdate.menuMissed', { count: missedCount.value }) }
        : action,
    )
    const check: UiAction = {
      id: 'check',
      label: t('automationsManager.check'),
      icon: FlaskConical,
      hidden: !runs(now),
      run: () => (checkOpen.value = true),
    }
    const [toggle, ...rest] = own
    return [
      ...(toggle ? [toggle] : []),
      check,
      ...rest,
      { id: 'delete', label: t('actions.delete'), icon: Trash2, destructive: true, separated: true, run: remove },
    ]
  })
  const enable = () => {
    if (item.value) setActive(item.value, true)
  }
  return { menu, checkOpen, backdateOpen, enable }
}
