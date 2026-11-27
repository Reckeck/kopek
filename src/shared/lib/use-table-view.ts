import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import {
  formatSort,
  nextSort,
  parseHidden,
  parseSort,
  sortRows,
  toggleHidden,
  type SortValue,
  type TableSort,
  type TableViewColumn,
} from './table-view'

const storageKey = (table: string) => `table-view.${table}.hidden`

function read(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null
  } catch {
    return null
  }
}

function write(key: string, value: string) {
  try {
    globalThis.localStorage?.setItem(key, value)
  } catch {
    // Private mode or blocked storage: the choice lasts for this visit only.
  }
}

/**
 * The shared view of a desktop table: columns the owner hid (kept per table in localStorage) and the sort of
 * `?sort=col:dir` (asc → desc → off). The table draws `SortHead` / `ColumnsMenu` from `shared/ui/table-head` and sorts
 * its rows with `sorted`.
 */
export function useTableView(table: string, columns: readonly TableViewColumn[]) {
  const route = useRoute()
  const router = useRouter()
  const hidden = ref(parseHidden(read(storageKey(table)), columns))

  const sort = computed(() => parseSort(route.query.sort, columns))
  function cycle(id: string) {
    const next: TableSort | null = nextSort(sort.value, id)
    void router.replace({ query: { ...route.query, sort: formatSort(next) } })
  }
  const dirOf = (id: string) => (sort.value?.id === id ? sort.value.dir : null)

  const isShown = (id: string) => !hidden.value.includes(id)
  function toggle(id: string) {
    hidden.value = toggleHidden(hidden.value, id, columns)
    write(storageKey(table), JSON.stringify(hidden.value))
  }
  const sorted = <Row>(rows: readonly Row[], values: Readonly<Record<string, (row: Row) => SortValue>>) =>
    sortRows(rows, sort.value, values)

  return { sort, dirOf, cycle, isShown, hidden, toggle, sorted }
}

export type TableView = ReturnType<typeof useTableView>
