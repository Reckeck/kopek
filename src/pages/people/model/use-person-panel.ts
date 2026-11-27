import { type Ref, computed, onScopeDispose, watch } from 'vue'

import { pushBackLayer } from '@/shared/lib/back-stack'
import { useContactSelection } from '@/shared/lib/contact-selection'
import { useIsPhone } from '@/shared/lib/phone'

/**
 * The person open in the panel of «Люди» / «Долги» (owner 27.11, Q34): only after a click (`?contact=`, like the
 * contacts list), never picked by default, and only while they are still in `ids`. A phone has no panel: a row opens
 * the person's page. The open panel is a layer: Back closes it first (Esc and «×» are the panel's own).
 */
export function usePersonPanel(ids: Ref<readonly string[]>) {
  const isPhone = useIsPhone()
  const { selectedId, select, clear } = useContactSelection()
  const picked = computed(() => (!isPhone.value && ids.value.includes(selectedId.value) ? selectedId.value : ''))
  let release: (() => void) | null = null
  watch(
    picked,
    (now) => {
      release?.()
      release = now ? pushBackLayer(clear) : null
    },
    { immediate: true },
  )
  onScopeDispose(() => release?.())
  return { picked, select, clear }
}
