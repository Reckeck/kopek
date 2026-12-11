import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

/**
 * The open operation, in the address (`?op=<id>`): any screen can link to it and «Back» closes it. Another row opened
 * beside the list takes the place of the open one, so one «Back» is enough however many were looked at.
 */
export function useCryptoOpOpen() {
  const route = useRoute()
  const router = useRouter()

  const openId = computed(() => (typeof route.query.op === 'string' ? route.query.op : ''))
  function open(id: string) {
    if (id === openId.value) return
    const query = { ...route.query, op: id }
    void (openId.value ? router.replace({ query }) : router.push({ query }))
  }
  function close() {
    const { op: _op, ...rest } = route.query
    void router.replace({ query: rest })
  }
  return { openId, open, close }
}
