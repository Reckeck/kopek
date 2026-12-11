import { computed, type MaybeRefOrGetter, onScopeDispose, ref, toValue, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { OPEN_QUERY_KEY, OP_QUERY_KEY, openStack } from './entity-link'

/**
 * The card of an operation the crypto module read, in the address (`?op=<id>`). One card for the whole app, as
 * `tx-details` is for the journal's operations: any list opens it where it stands, the page's detail panel draws it when
 * the page claims it (`useCryptoOpCardHost`), the shell's sheet otherwise, and «Back» closes it.
 */
const hosts = ref(0)

/** True while a page draws the card in its own panel: the shell then draws no sheet for it. */
export const cryptoOpInline = computed(() => hosts.value > 0)

/** The card belongs to the calling page's panel while `active` holds and the page lives. */
export function useCryptoOpCardHost(active: MaybeRefOrGetter<boolean> = true) {
  let held = false
  const drop = () => {
    if (held) hosts.value -= 1
    held = false
  }
  watch(
    () => toValue(active),
    (on) => {
      if (on && !held) {
        hosts.value += 1
        held = true
      } else if (!on) drop()
    },
    { immediate: true, flush: 'sync' },
  )
  onScopeDispose(drop)
}

/**
 * The open operation: another row opened beside the list takes the place of the open card (a journal operation's one
 * too), so one «Back» is enough however many were looked at.
 */
export function useCryptoOpOpen() {
  const route = useRoute()
  const router = useRouter()

  const openId = computed(() => (typeof route.query[OP_QUERY_KEY] === 'string' ? route.query[OP_QUERY_KEY] : ''))
  async function open(id: string) {
    const cards = openStack(route.query)
    if (id === openId.value && !cards.length) return
    const { [OPEN_QUERY_KEY]: _open, ...rest } = route.query
    const query = { ...rest, [OP_QUERY_KEY]: id }
    await (openId.value || cards.length ? router.replace({ query }) : router.push({ query }))
  }
  function close() {
    const { [OP_QUERY_KEY]: _op, ...rest } = route.query
    void router.replace({ query: rest })
  }
  return { openId, open, close }
}
