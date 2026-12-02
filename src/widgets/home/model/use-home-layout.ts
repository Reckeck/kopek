import { computed, shallowRef } from 'vue'

import { useIsPhone } from '@/shared/lib/phone'

import { useAreas } from '@/shared/lib/areas'

import { blockGated, blockShown } from '../lib/home-level'
import { useHomeAreas } from './use-home-areas'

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
  const areas = useHomeAreas()
  const known = useAreas().known
  /** Until the settings arrive a gated block keeps its place (drawn as a skeleton), then it shows or goes. */
  const pending = (block: HomeBlock) => !known.value && blockGated(block)
  const device = computed(() => (isPhone.value ? 'phone' : 'desktop'))
  /** The blocks the level and the modules allow, in this device's order: the sheet lists these and Home draws them. */
  const order = computed(() =>
    orderOf(layout.value, device.value).filter((block) => pending(block) || blockShown(block, areas.value)),
  )
  const set = (next: HomeLayout) => {
    layout.value = next
    write(next)
  }
  return {
    shown: computed(() => shownBlocks(layout.value, device.value).filter((block) => order.value.includes(block))),
    order,
    pending,
    isHidden: (block: HomeBlock) => layout.value.hidden.includes(block),
    changed: computed(() => layout.value.order !== null || layout.value.hidden.length > 0),
    toggle: (block: HomeBlock, shown: boolean) => set(toggleBlock(layout.value, block, shown)),
    move: (block: HomeBlock, delta: -1 | 1) => set(moveBlock(layout.value, device.value, block, delta, order.value)),
    reset: () => set({ ...DEFAULT_LAYOUT }),
  }
}
