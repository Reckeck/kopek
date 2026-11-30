import { computed, shallowRef } from 'vue'

import { useIsPhone } from '@/shared/lib/phone'

import {
  DEFAULT_LAYOUT,
  HOME_LAYOUT_KEY,
  type HomeBlock,
  type HomeLayout,
  moveBlock,
  orderOf,
  parseLayout,
  shownBlocks,
  toggleBlock,
} from '../lib/home-layout'

function read(): HomeLayout {
  try {
    return parseLayout(globalThis.localStorage?.getItem(HOME_LAYOUT_KEY))
  } catch {
    return { ...DEFAULT_LAYOUT }
  }
}

function write(layout: HomeLayout) {
  try {
    if (layout.order === null && !layout.hidden.length) globalThis.localStorage?.removeItem(HOME_LAYOUT_KEY)
    else globalThis.localStorage?.setItem(HOME_LAYOUT_KEY, JSON.stringify(layout))
  } catch {
    // A browser without storage keeps the choice for this session only.
  }
}

/** One layout for the whole app: the page and its «Настроить» sheet read and change the same one. */
const layout = shallowRef<HomeLayout>(read())

/** Home's blocks as the user arranged them (spec redesign A, 04 Home «Настроить»); each change is kept at once. */
export function useHomeLayout() {
  const isPhone = useIsPhone()
  const device = computed(() => (isPhone.value ? 'phone' : 'desktop'))
  const set = (next: HomeLayout) => {
    layout.value = next
    write(next)
  }
  return {
    shown: computed(() => shownBlocks(layout.value, device.value)),
    order: computed(() => orderOf(layout.value, device.value)),
    isHidden: (block: HomeBlock) => layout.value.hidden.includes(block),
    changed: computed(() => layout.value.order !== null || layout.value.hidden.length > 0),
    toggle: (block: HomeBlock, shown: boolean) => set(toggleBlock(layout.value, block, shown)),
    move: (block: HomeBlock, delta: -1 | 1) => set(moveBlock(layout.value, device.value, block, delta)),
    reset: () => set({ ...DEFAULT_LAYOUT }),
  }
}
