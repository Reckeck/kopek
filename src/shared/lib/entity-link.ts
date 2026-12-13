import { computed } from 'vue'
import { type LocationQuery, type RouteLocationRaw, useRoute, useRouter } from 'vue-router'

/**
 * Addresses of entities (plan J1). Every entity opens as a card over the
 * current screen: `?open=goal:g1~tx:t9` is a stack, the last one on top.
 * A wallet, a goal, a workflow and a calculator scenario have pages of their own.
 */
export const ENTITY_KINDS: readonly EntityKind[] = [
  'store',
  'tx',
  'category',
  'contact',
  'goal',
  'budget',
  'automation',
  'workflow',
  'reminder',
  'alert',
  'asset',
  'scenario',
  'defi_position',
  'document',
  'product',
]

/** The query key of the card stack. */
export const OPEN_QUERY_KEY = 'open'
/** The query key of an open operation of the crypto module (`crypto-op-card`): one card, not part of the stack. */
export const OP_QUERY_KEY = 'op'
const STACK_SEPARATOR = '~'
/** Deeper than this, the oldest card drops off: the address stays short. */
const STACK_LIMIT = 8

/** `kind:id`; an asset id may hold colons itself. */
export function entityKey(target: EntityRef): string {
  return `${target.kind}:${target.id}`
}

export function parseEntityKey(raw: string): EntityRef | null {
  const colon = raw.indexOf(':')
  if (colon <= 0) return null
  const kind = raw.slice(0, colon) as EntityKind
  const id = raw.slice(colon + 1)
  return ENTITY_KINDS.includes(kind) && id ? { kind, id } : null
}

/** A limit's name leads to its category when it has one, else to the limit's own card. */
export function budgetEntity(budget: Pick<Budget, 'id' | 'target'>): EntityRef {
  const { target } = budget
  return typeof target === 'object' && 'category' in target
    ? { kind: 'category', id: target.category }
    : { kind: 'budget', id: budget.id }
}

export function sameEntity(left: EntityRef | null | undefined, right: EntityRef | null | undefined): boolean {
  return !!left && !!right && left.kind === right.kind && left.id === right.id
}

/** The open cards from the query, bottom first. */
export function openStack(query: LocationQuery): EntityRef[] {
  const raw = query[OPEN_QUERY_KEY]
  const value = Array.isArray(raw) ? raw[0] : raw
  if (typeof value !== 'string' || !value) return []
  return value
    .split(STACK_SEPARATOR)
    .map(parseEntityKey)
    .filter((target): target is EntityRef => target !== null)
}

/** The query with `stack` as its open cards (none: the key is dropped). */
export function withOpenStack(query: LocationQuery, stack: EntityRef[]): LocationQuery {
  const { [OPEN_QUERY_KEY]: _open, ...rest } = query
  if (!stack.length) return rest
  return { ...rest, [OPEN_QUERY_KEY]: stack.slice(-STACK_LIMIT).map(entityKey).join(STACK_SEPARATOR) }
}

/** The page of an entity that has one: a wallet, a goal, a workflow, an asset, a DeFi position. */
export function entityPage(target: EntityRef): RouteLocationRaw | null {
  if (target.kind === 'store') return { name: 'wallet', params: { id: target.id } }
  if (target.kind === 'goal') return { name: 'money-goal', params: { id: target.id } }
  if (target.kind === 'workflow') return { name: 'workflow-edit', params: { id: target.id } }
  if (target.kind === 'asset') return { name: 'capital-asset', params: { id: target.id } }
  if (target.kind === 'defi_position') return { name: 'capital-position', params: { id: target.id } }
  if (target.kind === 'document') return { name: 'document', params: { id: target.id } }
  return null
}

/**
 * `store:<id>` / `goal:<id>` / `workflow:<id>` for a raw link to an entity's page, else
 * nothing: the `data-entity` mark a plain RouterLink carries (docs/ui-links.md, 30).
 */
export function pageEntityKey(to: RouteLocationRaw | null | undefined): string | undefined {
  if (!to || typeof to !== 'object' || !('name' in to) || !to.params) return undefined
  const id = to.params.id
  if (typeof id !== 'string' || !id) return undefined
  if (to.name === 'wallet') return `store:${id}`
  if (to.name === 'money-goal') return `goal:${id}`
  if (to.name === 'workflow-edit') return `workflow:${id}`
  if (to.name === 'capital-asset') return `asset:${id}`
  if (to.name === 'capital-position') return `defi_position:${id}`
  if (to.name === 'document') return `document:${id}`
  return undefined
}

/**
 * Where a link to `target` leads from the current address: its page, or the
 * card pushed onto the stack. A card already on top is not pushed twice.
 */
export function entityLocation(target: EntityRef, query: LocationQuery): RouteLocationRaw {
  const page = entityPage(target)
  if (page) return page
  const stack = openStack(query)
  if (sameEntity(stack.at(-1), target)) return { query }
  return { query: withOpenStack(query, [...stack, target]) }
}

/** `replace`: the card takes the place of the top one (‹ › between neighbours) instead of stacking over it. */
/**
 * `replace`: the top card gives way to the target (‹ › stepping). `swap`: the same, but only when the top card is of
 * the target's kind — a row of a list opens its card in place of the one it showed, instead of piling cards up.
 */
export type OpenMode = 'replace' | 'swap'
type Opener = (target: EntityRef, mode?: OpenMode) => void
let opener: Opener | null = null

/** The shell registers how to open a card, for code outside components. */
export function registerEntityOpener(open: Opener): () => void {
  opener = open
  return () => {
    if (opener === open) opener = null
  }
}

/** Open the card of `target` from anywhere; `false` before the shell is up. */
export function openEntity(target: EntityRef, mode?: OpenMode): boolean {
  if (!opener) return false
  opener(target, mode)
  return true
}

/** Open, step back from and close cards on the current route. */
export function useEntityNav() {
  const route = useRoute()
  const router = useRouter()
  const stack = computed(() => openStack(route.query))
  const top = computed(() => stack.value.at(-1) ?? null)

  function open(target: EntityRef, mode?: OpenMode) {
    const swap = mode === 'swap' && top.value?.kind === target.kind
    // A list that mixes both kinds of operations: the row's card takes the place of an open one of the crypto module.
    if (mode === 'swap' && !stack.value.length && route.query[OP_QUERY_KEY]) {
      const { [OP_QUERY_KEY]: _op, ...rest } = route.query
      void router.replace({ query: withOpenStack(rest, [target]) })
      return
    }
    if ((mode === 'replace' || swap) && stack.value.length) {
      void router.replace({ query: withOpenStack(route.query, [...stack.value.slice(0, -1), target]) })
      return
    }
    void router.push(entityLocation(target, route.query))
  }
  /** Drop the top card: the one under it shows again. */
  function back() {
    void router.replace({ query: withOpenStack(route.query, stack.value.slice(0, -1)) })
  }
  function closeAll() {
    void router.replace({ query: withOpenStack(route.query, []) })
  }
  return { stack, top, open, back, closeAll }
}
