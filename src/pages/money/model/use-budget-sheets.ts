import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { type BudgetSheetKind, sheetRequest, withoutSheetRequest } from '../lib/sheet-link'

/**
 * Which of the budget's sheets is open and on which row. A `?sheet=` or `?new=limit&category=` link opens one, then
 * leaves the address (the palette, the spent glance, an old `/money/plan?new=limit` address).
 */
export function useBudgetSheets() {
  const route = useRoute()
  const router = useRouter()
  const kind = ref<BudgetSheetKind | null>(null)
  const focus = ref('')

  function show(next: BudgetSheetKind, focusId = '') {
    focus.value = focusId
    kind.value = next
  }
  const isOpen = (which: BudgetSheetKind) => kind.value === which
  function setOpen(which: BudgetSheetKind, value: boolean) {
    if (value) kind.value = which
    else if (kind.value === which) kind.value = null
  }

  watch(
    () => route.query,
    (query) => {
      const request = sheetRequest(query)
      if (!request) return
      show(request.kind, request.focus)
      void router.replace({ query: withoutSheetRequest(query) })
    },
    { immediate: true },
  )

  return { kind, focus, show, isOpen, setOpen }
}
