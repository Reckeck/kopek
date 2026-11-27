import type { Ref } from 'vue'

/** The focusable lines of the list: the «All» row and every wallet row or parent heading. */
const ROWS = '[data-picker-all], [data-tree-row]'

/**
 * Keyboard of the wallet tree: ↑ ↓ move between the lines, ← folds an open parent or steps up to the parent,
 * → unfolds a folded parent or steps into its first child. A line carries `data-tree-key`, `data-tree-parent` and,
 * when it has children, `data-tree-open`.
 */
export function useTreeKeys(list: Ref<HTMLElement | null>, toggle: (key: string, open: boolean) => void) {
  const rows = () => [...(list.value?.querySelectorAll<HTMLElement>(ROWS) ?? [])]
  const focusAt = (index: number) => rows()[Math.max(0, index)]?.focus()

  function onKeydown(event: KeyboardEvent) {
    const all = rows()
    const current = (event.target as HTMLElement).closest<HTMLElement>(ROWS)
    const index = current ? all.indexOf(current) : -1
    const key = current?.dataset.treeKey
    const open = current?.dataset.treeOpen
    if (event.key === 'ArrowDown') focusAt(Math.min(index + 1, all.length - 1))
    else if (event.key === 'ArrowUp') focusAt(index - 1)
    else if (event.key === 'ArrowLeft' && key && open === 'true') toggle(key, false)
    else if (event.key === 'ArrowLeft' && current?.dataset.treeParent) {
      all.find((row) => row.dataset.treeKey === current.dataset.treeParent)?.focus()
    } else if (event.key === 'ArrowRight' && key && open === 'false') toggle(key, true)
    else if (event.key === 'ArrowRight' && open === 'true') focusAt(index + 1)
    else return
    event.preventDefault()
  }

  return { onKeydown, focusFirst: () => focusAt(0) }
}
