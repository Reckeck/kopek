import { ref } from 'vue'

/** Which rows of a list are open: closed by default, local to the block that asks. */
export function useExpandedKeys() {
  const open = ref<ReadonlySet<string>>(new Set())
  const isOpen = (key: string) => open.value.has(key)
  function toggle(key: string) {
    const next = new Set(open.value)
    if (!next.delete(key)) next.add(key)
    open.value = next
  }
  return { isOpen, toggle }
}
