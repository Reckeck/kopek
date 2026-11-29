import { type MaybeRefOrGetter, type Ref, onScopeDispose, readonly, ref, shallowRef, toValue, watch } from 'vue'

import { EXIT_MS } from './late-portal'

/**
 * A closing dialog, sheet or popover keeps its content while it slides away (owner, 27.11): what it shows is
 * cleared only once it is gone. Resetting a form or a list the moment `open` turns false blanks the panel
 * first and animates an empty frame out.
 */

/**
 * Runs `reset` after the layer closed and its exit animation ended (`EXIT_MS`, the time its portal stays).
 * Opened again before then, it runs at once, before the opening fills the layer (a sync watcher runs ahead of
 * the `open` watchers that start the form).
 */
export function useResetAfterClose(open: MaybeRefOrGetter<boolean>, reset: () => void, delay = EXIT_MS) {
  let timer: ReturnType<typeof setTimeout> | undefined
  const run = () => {
    timer = undefined
    reset()
  }
  watch(
    () => toValue(open),
    (isOpen) => {
      const pending = timer !== undefined
      clearTimeout(timer)
      timer = undefined
      if (!isOpen) timer = setTimeout(run, delay)
      else if (pending) run()
    },
    { flush: 'sync' },
  )
  onScopeDispose(() => clearTimeout(timer))
}

/**
 * `value` while the layer is open; the last one it showed while it closes. For a panel whose content comes
 * from the thing that closes it: the card at `?open=` drawn from the address, the item a parent clears.
 */
export function useHeldWhileClosed<Value>(
  open: MaybeRefOrGetter<boolean>,
  value: MaybeRefOrGetter<Value>,
): Readonly<Ref<Value>> {
  const held = shallowRef(toValue(value)) as Ref<Value>
  // Batched (`pre`), not sync: a step that closes the layer and clears its value lands as one change, whatever
  // order the two refs (or a child's props) are updated in. A child runs these before it re-renders.
  watch(
    () => [toValue(open), toValue(value)] as const,
    ([isOpen, next]) => {
      if (isOpen) held.value = next
    },
  )
  return readonly(held) as Readonly<Ref<Value>>
}

/**
 * True while the layer is open and until it has slid away: for a body drawn only while open
 * (`v-if="shown"`), so it is not dropped before the closing animation ends.
 */
export function useShownWhileOpen(open: MaybeRefOrGetter<boolean>): Readonly<Ref<boolean>> {
  const shown = ref(toValue(open))
  // Registered first: on an opening before the end, the pending reset runs before `shown` turns true.
  useResetAfterClose(open, () => (shown.value = false))
  watch(
    () => toValue(open),
    (isOpen) => {
      if (isOpen) shown.value = true
    },
    { flush: 'sync' },
  )
  return readonly(shown)
}

/**
 * Fills a form each time its layer opens (owner, Q66): also when it is created already open (a dialog opened by the
 * address, mounted with `open` true) and when the record it edits (`key`, e.g. its id) arrives or changes while it
 * is open. A plain `watch(open)` misses the first two, and the form opens on its defaults. Runs before the first
 * render, so the layer never shows the defaults first; a refetch of the same record does not wipe what was typed.
 */
export function useFillOnOpen(open: MaybeRefOrGetter<boolean>, fill: () => void, key: () => unknown = () => null) {
  watch(
    () => [toValue(open), key()] as const,
    ([isOpen, current], previous) => {
      if (!isOpen) return
      if (previous?.[0] && previous[1] === current) return
      fill()
    },
    { immediate: true },
  )
}
