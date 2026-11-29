<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Wallet } from 'lucide-vue-next'

import { cn } from '@/shared/lib/utils'
import { PickerAllRow } from '@/shared/ui/picker-all-row'

import { visibleItems, type WalletTreeGroup } from '../../lib/wallet-tree'
import StoreTreeRow from './StoreTreeRow.vue'
import TickBox from './TickBox.vue'
import { useTreeKeys } from './use-tree-keys'

/**
 * The body of the wallet picker: the optional «All» row, then a section per purpose with a sticky heading (its name and
 * total) over the wallet tree. Each parent folds on its own; a search shows the matches with their parents. With
 * `checked` (several wallets, board 1084356) every line carries a tick box instead of the one picked line.
 */
const props = defineProps<{
  groups: (WalletTreeGroup & { totalText: string })[]
  /** The picked wallet, `''` for «all», `null` for none. */
  picked: string | null
  search: string
  emptyLabel?: string
  phone: boolean
  /** Several wallets: the ticked ones. */
  checked?: Set<string> | null
}>()
const emit = defineEmits<{ pick: [id: string] }>()
const { t } = useI18n()

const collapsed = ref(new Set<string>())
function toggle(key: string, open: boolean) {
  const next = new Set(collapsed.value)
  if (open) next.delete(key)
  else next.add(key)
  collapsed.value = next
}
const list = ref<HTMLElement | null>(null)
const { onKeydown } = useTreeKeys(list, toggle)

const tree = computed(() => props.groups.some((group) => group.items.some((item) => item.childKeys.length > 0)))
const shown = computed(() =>
  props.groups
    .map((group) => ({ ...group, visible: visibleItems(group.items, collapsed.value, props.search) }))
    .filter((group) => group.visible.length > 0),
)
/** Whether a parent's children show: always while searching, so a match is never folded away. */
const openOf = (key: string, hasChildren: boolean) =>
  hasChildren ? !!props.search.trim() || !collapsed.value.has(key) : undefined
const isPicked = (id: string | undefined) => (id === undefined ? false : props.checked ? props.checked.has(id) : id === props.picked)
</script>

<template>
  <div ref="list" class="grid grid-cols-[minmax(0,1fr)]" data-store-tree>
    <PickerAllRow
      v-if="props.emptyLabel"
      :label="props.emptyLabel"
      :active="props.picked === ''"
      :icon="Wallet"
      compact
      @keydown="onKeydown"
      @pick="emit('pick', '')"
    >
      <TickBox v-if="props.checked" :on="props.picked === ''" />
    </PickerAllRow>
    <p v-if="shown.length === 0" class="py-6 text-center text-sm text-muted-foreground">{{ t('quickAdd.noStore') }}</p>
    <section v-for="group in shown" :key="group.purpose ?? 'all'" class="grid grid-cols-[minmax(0,1fr)] pb-1" :data-store-group="group.purpose ?? 'all'">
      <!-- money: plain — the group total is preformatted by the picker -->
      <h3
        v-if="group.purpose"
        :class="
          cn(
            'sticky z-sticky flex h-8 items-center justify-between gap-3 px-1.5 text-xs font-medium text-muted-foreground',
            // The popover's scroller has a 4 px inset on top: the heading sticks over it, so no row peeks out above.
            props.phone ? 'top-0 bg-card' : '-top-1 bg-popover',
          )
        "
      >
        <span>{{ t(`purpose.${group.purpose}`) }}</span>
        <span class="tabular-nums">{{ group.totalText }}</span>
      </h3>
      <StoreTreeRow
        v-for="item in group.visible"
        :key="item.key"
        :item="item"
        :picked="isPicked(item.row?.id)"
        :multi="!!props.checked"
        :open="openOf(item.key, item.childKeys.length > 0)"
        :tree="tree"
        :search="props.search"
        :phone="props.phone"
        @pick="item.row && !item.row.disabled && emit('pick', item.row.id)"
        @toggle="toggle(item.key, collapsed.has(item.key))"
        @keydown="onKeydown"
      />
    </section>
  </div>
</template>
