import { type Ref, computed, ref, watch } from 'vue'
import { useResizeObserver, useScroll } from '@vueuse/core'

import { FAB_SCROLL_STEP, fabHiddenAfterScroll } from '../lib/bottom-fab'
import { PAGE_SCROLL_PADDING_BOTTOM } from '../lib/page-bottom'

/**
 * The page scroller's state for the shell (owner, 27.11):
 * - `--page-view-height`: the scroller's own height, for the pages' sticky detail panels (Q32);
 * - `--page-bottom-inset`: what covers the scroller's bottom, under the page's ≤ 30 px gap (Q38, `lib/page-bottom`);
 * - `scrolled`: the page has moved up, so the top bar draws a hairline instead of a hard cut (Q32);
 * - `fabHidden`: the page is scrolling down, so the phone's «+» steps aside (owner, 05.12).
 */
export function usePageScroller(
  scroller: Readonly<Ref<{ $el: HTMLElement } | null>>,
  fullscreen: Ref<boolean>,
  bottomInset: Ref<string>,
) {
  const element = computed(() => scroller.value?.$el ?? null)
  const viewHeight = ref(0)
  useResizeObserver(element, () => {
    viewHeight.value = element.value?.clientHeight ?? 0
  })
  const { y: scrollTop } = useScroll(element)
  const scrolled = computed(() => !fullscreen.value && scrollTop.value > 0)
  const fabHidden = ref(false)
  let decidedAt = 0
  watch(scrollTop, (top) => {
    const next = fabHiddenAfterScroll(fabHidden.value, decidedAt, top)
    if (Math.abs(top - decidedAt) >= FAB_SCROLL_STEP) decidedAt = top
    fabHidden.value = next
  })
  const scrollerStyle = computed(() => ({
    '--page-bottom-inset': bottomInset.value,
    scrollPaddingBottom: PAGE_SCROLL_PADDING_BOTTOM,
    ...(viewHeight.value ? { '--page-view-height': `${viewHeight.value}px` } : {}),
  }))
  return { scrolled, fabHidden, scrollerStyle }
}
