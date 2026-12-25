import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/vue-query'
import { refDebounced } from '@vueuse/core'

import { parseError } from '@/shared/api/ipc'
import { useIsPhone } from '@/shared/lib/phone'

import { DEV_VAULT_KEY, devVaultApi } from '../api/dev-vault'
import { groupCollections, groupOf } from './groups'
import type { JsonValue } from './json'

/** Rows of one page of a collection («load more» asks for the next). */
export const RECORDS_PAGE = 200
/** A search over all collections stops at this many hits. */
export const SEARCH_CAP = 50
/** A record query starts from this many characters. */
const QUERY_MIN = 2

export interface SearchHit {
  collection: string
  row: DevRecordRow
}

/** Which screen a phone shows: the stack is the URL (`?c=<collection>&i=<index>`), so «Back» pops one level. */
export type BrowserStage = 'collections' | 'records' | 'record'

/** Why the page cannot show the vault, as a locale key suffix; `null`: an ordinary error. */
export function blockOf(error: unknown): 'release' | 'locked' | null {
  if (!error) return null
  const { code, message } = parseError(error)
  if (code === 'REQUIRES_UNLOCK') return 'locked'
  // A release backend has no such command: Tauri answers «Command … not found», the socket `UNKNOWN_COMMAND`.
  if (code === 'UNKNOWN_COMMAND' || code === 'NO_BACKEND' || /dev_vault_\w+ not found/.test(message)) return 'release'
  return null
}

export function useVaultBrowser() {
  const route = useRoute()
  const router = useRouter()
  const phone = useIsPhone()
  const queryClient = useQueryClient()

  const overview = useQuery({
    queryKey: [DEV_VAULT_KEY, 'overview'],
    queryFn: devVaultApi.overview,
    retry: false,
  })
  const collections = computed(() => overview.data.value?.collections ?? [])

  const collectionName = computed(() => (typeof route.query.c === 'string' ? route.query.c : null))
  const collection = computed(() => collections.value.find((row) => row.name === collectionName.value) ?? null)
  const pickedIndex = computed(() => {
    const raw = typeof route.query.i === 'string' ? Number(route.query.i) : Number.NaN
    return Number.isInteger(raw) && raw >= 0 ? raw : null
  })
  /** The record on screen: a single is its own only record. */
  const recordIndex = computed(() => {
    if (!collection.value) return null
    return collection.value.kind === 'single' ? 0 : pickedIndex.value
  })
  const stage = computed<BrowserStage>(() => {
    if (!collection.value) return 'collections'
    return recordIndex.value === null ? 'records' : 'record'
  })

  const search = ref('')
  const everywhere = ref(false)
  const term = refDebounced(search, 200)
  const recordQuery = computed(() => {
    const text = term.value.trim()
    return text.length >= QUERY_MIN ? text : null
  })

  const groups = computed(() => {
    const text = search.value.trim().toLowerCase()
    const shown = collections.value.filter(
      (row) => !text || row.name.includes(text) || row.name === collectionName.value,
    )
    return groupCollections(shown)
  })

  const records = useInfiniteQuery({
    queryKey: computed(() => [DEV_VAULT_KEY, 'records', collectionName.value, recordQuery.value]),
    queryFn: ({ pageParam }) =>
      devVaultApi.records({
        collection: collectionName.value ?? '',
        offset: pageParam,
        limit: RECORDS_PAGE,
        query: recordQuery.value,
      }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((sum, page) => sum + page.items.length, 0)
      return last.items.length > 0 && loaded < last.total ? loaded : undefined
    },
    enabled: computed(() => collection.value?.kind === 'list'),
    placeholderData: keepPreviousData,
  })
  const rows = computed(() => records.data.value?.pages.flatMap((page) => page.items) ?? [])
  const total = computed(() => records.data.value?.pages[0]?.total ?? 0)

  const record = useQuery({
    queryKey: computed(() => [DEV_VAULT_KEY, 'record', collectionName.value, recordIndex.value]),
    queryFn: () => devVaultApi.record(collectionName.value ?? '', recordIndex.value ?? 0),
    enabled: computed(() => collection.value !== null && recordIndex.value !== null),
    placeholderData: keepPreviousData,
    retry: false,
  })

  const hits = ref<SearchHit[]>([])
  const searching = ref(false)
  const searchError = ref<unknown>(null)
  let run = 0
  /** One collection after another, until the cap: a developer tool has no index. */
  async function searchEverywhere() {
    run += 1
    const mine = run
    hits.value = []
    searchError.value = null
    const query = recordQuery.value
    if (!everywhere.value || !query) {
      searching.value = false
      return
    }
    searching.value = true
    const found: SearchHit[] = []
    try {
      for (const row of collections.value) {
        if (found.length >= SEARCH_CAP) break
        const page = await devVaultApi.records({
          collection: row.name,
          offset: 0,
          limit: SEARCH_CAP - found.length,
          query,
        })
        if (mine !== run) return
        found.push(...page.items.map((item) => ({ collection: row.name, row: item })))
        hits.value = [...found]
      }
    } catch (err) {
      if (mine === run) searchError.value = err
    } finally {
      if (mine === run) searching.value = false
    }
  }
  watch([recordQuery, everywhere, collections], () => void searchEverywhere())

  /** A phone pushes (each level is a history entry, «Back» pops it); a desktop replaces: its split has no levels. */
  function go(query: Record<string, string>) {
    void (phone.value ? router.push({ query }) : router.replace({ query }))
  }
  const openCollection = (name: string) => go({ c: name })
  const openRecord = (name: string, index: number) => go({ c: name, i: String(index) })
  const home = () => go({})
  /** One level up: the history entry below when this page pushed it, else the parent screen in place. */
  function back() {
    if (phone.value && window.history.state?.back) {
      router.back()
      return
    }
    const name = collectionName.value
    const parent = stage.value === 'record' && name && collection.value?.kind === 'list' ? { c: name } : {}
    void router.replace({ query: parent })
  }
  const refresh = () => queryClient.invalidateQueries({ queryKey: [DEV_VAULT_KEY] })

  return {
    overview,
    block: computed(() => blockOf(overview.error.value)),
    collections,
    groups,
    collection,
    collectionName,
    recordIndex,
    group: computed(() => (collectionName.value ? groupOf(collectionName.value) : null)),
    stage,
    search,
    everywhere,
    recordQuery,
    records,
    rows,
    total,
    record,
    recordValue: computed(() => record.data.value as JsonValue | undefined),
    hits,
    searching,
    searchError,
    openCollection,
    openRecord,
    home,
    back,
    refresh,
  }
}

export type VaultBrowser = ReturnType<typeof useVaultBrowser>
