import { useRoute, useRouter } from 'vue-router'

type Patch = Record<string, string | undefined>

/**
 * Changes to the address's query made in one tick land in one `router.replace`: two setters called one after the
 * other (a calendar's month, then its day) would otherwise each spread the old query and the second would undo the
 * first. `undefined` takes a key off.
 */
export function useQueryPatch(): (patch: Patch) => void {
  const route = useRoute()
  const router = useRouter()
  let pending: Patch | null = null
  return (patch) => {
    const first = pending === null
    pending = { ...(pending ?? {}), ...patch }
    if (!first) return
    queueMicrotask(() => {
      const next = pending
      pending = null
      void router.replace({ query: { ...route.query, ...next } })
    })
  }
}
