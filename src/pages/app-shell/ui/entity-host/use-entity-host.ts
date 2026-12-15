import { computed, onScopeDispose, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { type EntityDialogKind, type EntityDialogRequest, entityDialog } from '@/shared/lib/entity-actions'
import { entityPage, registerEntityOpener, useEntityNav } from '@/shared/lib/entity-link'
import { openCalculator } from '@/shared/lib/tools'
import { quickAddOpen } from '@/shared/lib/quick-add'
import { rememberEntity } from '@/shared/lib/recent-entities'
import { txCardInline } from '@/shared/lib/tx-details'

/**
 * The cards open at `?open=`: the top one is drawn, `Back` or closing it
 * shows the one under it.
 */
/** Kinds that are screens now: an old `?open=` address of one lands on its page. */
const PAGE_KINDS: ReadonlySet<EntityKind> = new Set(['goal', 'asset', 'defi_position'])

export function useEntityHost() {
  const nav = useEntityNav()
  onScopeDispose(registerEntityOpener(nav.open))

  const top = nav.top
  const router = useRouter()
  watch(top, (target) => {
    if (target) rememberEntity(target)
  })
  // A goal (boards 529264, 995356) and an asset (383072, 1017793) are screens now: an old `?open=` address lands there.
  watch(
    top,
    (target) => {
      const page = target && PAGE_KINDS.has(target.kind) ? entityPage(target) : null
      if (page) void router.replace(page)
    },
    { immediate: true },
  )
  // A saved calculator scenario is a dialog now: an `?open=` address of one opens the calculator and leaves the stack.
  watch(
    top,
    (target) => {
      if (target?.kind !== 'scenario') return
      openCalculator(target.id)
      nav.back()
    },
    { immediate: true },
  )
  const card = useQuery({
    queryKey: computed(() => ['entity-card', top.value?.kind, top.value?.id]),
    queryFn: () => call<EntityCard>('get_entity_card', { target: top.value }),
    enabled: computed(() => top.value !== null && top.value.kind !== 'product'),
    placeholderData: keepPreviousData,
  })
  /** A placeholder from the previous card is not this card. */
  const current = computed(() => {
    const data = card.data.value
    const target = top.value
    return data && target && data.target.kind === target.kind && data.target.id === target.id ? data : null
  })

  /** A deleted operation has no card to show: the one under it (or the page) comes back. */
  watch(
    () => top.value?.kind === 'tx' && current.value?.missing === true,
    (gone) => {
      if (gone) nav.back()
    },
  )
  /**
   * «Изменить» of an operation opened from another card drops its card and opens the quick form. The card under it would
   * come back a moment later on top of the form and take the focus and the taps from it: it waits for the form to close.
   */
  const waiting = ref(false)
  watch(nav.stack, (next, previous) => {
    if (quickAddOpen.value && next.length > 0 && next.length < previous.length) waiting.value = true
  })
  watch(quickAddOpen, (open) => {
    if (!open) waiting.value = false
  })
  /**
   * An operation has its own sheet (the Operations list draws it beside its rows instead), a product its own (W2.5), a
   * goal its screen; until
   * the other screens return in W4 the rest share the generic card.
   */
  const sheetOpen = (kind: 'tx' | 'product' | null) =>
    computed({
      get: () => {
        const shown = top.value?.kind
        if (!shown || waiting.value) return false
        if (kind === null) return !PAGE_KINDS.has(shown) && shown !== 'tx' && shown !== 'product'
        return shown === kind && !(kind === 'tx' && txCardInline.value)
      },
      set: (value: boolean) => {
        if (!value) nav.back()
      },
    })

  /**
   * The dialog asked for by a card action. The dialogs stay mounted (they
   * fill their fields when `open` turns on); the request stays after closing
   * so the closing dialog keeps its content.
   */
  const request = ref<EntityDialogRequest | null>(null)
  const closed = ref(false)
  watch(entityDialog, (next) => {
    if (!next) return
    request.value = next
    closed.value = false
    entityDialog.value = null
  })
  const dialogOpen = (kind: EntityDialogKind) =>
    computed({
      get: () => request.value?.dialog === kind && !closed.value,
      set: (value: boolean) => {
        closed.value = !value
      },
    })

  return {
    top,
    card,
    current,
    txCardOpen: sheetOpen('tx'),
    productOpen: sheetOpen('product'),
    cardOpen: sheetOpen(null),
    back: nav.back,
    request,
    goalOpen: dialogOpen('goal'),
    budgetOpen: dialogOpen('budget'),
    alertOpen: dialogOpen('alert'),
  }
}
