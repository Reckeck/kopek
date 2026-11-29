import { type MaybeRefOrGetter, onScopeDispose, shallowRef, toValue, watch } from 'vue'

/**
 * A screen's own title for the top bar, when it is a thing's name the route cannot know (an asset's ticker, a
 * position's pair): the page sets it while it is mounted, the shell reads it before the route's title. The last
 * page to set it owns it; leaving clears only its own.
 */
interface Claim {
  owner: symbol
  title: string
}

const claim = shallowRef<Claim | null>(null)

/** The title a mounted screen asked for, else `null`. */
export function screenTitle(): string | null {
  return claim.value?.title || null
}

/** Name the top bar after `title` while the calling component lives; `null` or empty leaves the route's title. */
export function useScreenTitle(title: MaybeRefOrGetter<string | null | undefined>) {
  const owner = Symbol('screen-title')
  watch(
    () => toValue(title) ?? '',
    (value) => {
      claim.value = { owner, title: value }
    },
    { immediate: true },
  )
  onScopeDispose(() => {
    if (claim.value?.owner === owner) claim.value = null
  })
}
