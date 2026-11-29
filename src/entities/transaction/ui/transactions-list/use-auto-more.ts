import type { ShallowRef } from 'vue'
import { useIntersectionObserver } from '@vueuse/core'

/**
 * 100 operations at a time (`TX_PAGE`); scrolling to the end of the list brings the next ones by itself (owner,
 * 29.11). The «Показать ещё» button stays for the keyboard and for a list too short to scroll; the 600 px margin
 * starts the load before the end shows. `anchor` is the button's row.
 */
export function useAutoMore(
  anchor: Readonly<ShallowRef<HTMLElement | null>>,
  canLoad: () => boolean,
  load: () => void,
) {
  useIntersectionObserver(
    anchor,
    ([entry]) => {
      if (entry?.isIntersecting && canLoad()) load()
    },
    { rootMargin: '600px 0px' },
  )
}
