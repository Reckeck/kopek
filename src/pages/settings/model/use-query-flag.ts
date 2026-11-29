import { type Ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

/**
 * A sheet a link opens on arrival (`?raise=1`, `?add=1`; the profile's vault card, Q18): once `ready` says the screen
 * can take it, `open` runs and the flag leaves the address, so Back and a reload do not open it again.
 */
export function useQueryFlag(name: string, open: () => void, ready: Ref<boolean> | (() => boolean) = () => true) {
  const route = useRoute()
  const router = useRouter()
  watch(
    [() => route.query[name], ready],
    ([flag, isReady]) => {
      if (flag !== '1' || !isReady) return
      open()
      const { [name]: _flag, ...rest } = route.query
      void router.replace({ query: rest })
    },
    { immediate: true },
  )
}
