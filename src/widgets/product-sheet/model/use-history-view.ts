import { type MaybeRefOrGetter, type Ref, computed, nextTick, reactive, toValue, watch } from 'vue'

import { useEntityNav } from '@/shared/lib/entity-link'

/** Rows of the history before «Показать ещё». */
const FIRST_ROWS = 12

const fresh = () => ({ currency: '', lacking: false, rows: FIRST_ROWS, scroll: 0 })

/**
 * How the purchases of the open product are looked at: the currency, only those without a quantity, how many rows and
 * the place in the list. An operation opened from a row covers the sheet, which is drawn anew on «Назад»: the view is
 * kept while the product is still under the operation, and starts over once its card is closed.
 */
export function useHistoryView(
  productId: MaybeRefOrGetter<string | null>,
  scroller: Readonly<Ref<HTMLElement | null>>,
) {
  const nav = useEntityNav()
  const view = reactive(fresh())
  /** The product on top, or the one under the operation opened from it. */
  const current = computed(
    () => toValue(productId) ?? nav.stack.value.filter((entry) => entry.kind === 'product').at(-1)?.id ?? null,
  )
  watch(current, () => Object.assign(view, fresh()))
  watch(
    scroller,
    async (element) => {
      if (!element || !view.scroll) return
      await nextTick()
      element.scrollTop = view.scroll
    },
    { flush: 'post' },
  )
  const keepPlace = () => (view.scroll = scroller.value?.scrollTop ?? 0)
  return { view, keepPlace }
}
