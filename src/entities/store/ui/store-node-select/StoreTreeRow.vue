<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, ChevronRight } from 'lucide-vue-next'

import { tintStyle } from '@/shared/lib/store-tint'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'

import { highlightParts, type WalletTreeItem } from '../../lib/wallet-tree'
import TickBox from './TickBox.vue'

/**
 * One line of the wallet tree (owner, 27.11): a 36 px row on a desktop, 44 px on a phone; the fold chevron, a bare
 * 20 px icon, the name with the search hits marked and the balance on the right. A sub-account is indented under its
 * parent with a thin guide line per level. A parent that is not on offer is a heading that folds its children.
 */
const props = defineProps<{
  item: WalletTreeItem
  picked: boolean
  /** `undefined`: no children; else whether they show. */
  open: boolean | undefined
  /** Whether any line of the picker has children: then every line keeps the chevron's place, so icons align. */
  tree: boolean
  search: string
  phone: boolean
  /** Several wallets: a tick box on the right instead of the check mark. */
  multi?: boolean
}>()
const emit = defineEmits<{ pick: []; toggle: [] }>()
const { t } = useI18n()

/** Indent per level, px; a guide line runs under the chevron of each parent level. */
const STEP = 20
const parts = computed(() => highlightParts(props.item.name, props.search))
const levels = computed(() => Array.from({ length: props.item.depth }, (_, level) => level))
/** A tree row is content, not a control of the size scale (`control-size`): 36 px in the dense desktop list, 44 px on a phone. */
const ROW = 'min-w-0 flex-1 justify-start gap-2 rounded-sm px-1.5 text-left font-normal'
</script>

<template>
  <div class="relative flex items-center" :style="{ paddingLeft: `${props.item.depth * STEP}px` }">
    <span
      v-for="level in levels"
      :key="level"
      class="pointer-events-none absolute inset-y-0 w-px bg-border"
      :style="{ left: `${level * STEP + 11}px` }"
      aria-hidden="true"
    />
    <span v-if="props.tree" class="grid w-6 shrink-0 place-items-center">
      <Button
        v-if="props.open !== undefined"
        type="button"
        variant="ghost"
        size="icon-xs"
        tabindex="-1"
        :aria-expanded="props.open"
        :aria-label="props.open ? t('storeSelect.collapse') : t('storeSelect.expand')"
        data-tree-fold
        @click="emit('toggle')"
      >
        <ChevronRight class="size-4 text-muted-foreground transition-transform" :class="props.open && 'rotate-90'" />
      </Button>
    </span>
    <Button
      type="button"
      variant="row"
      :class="cn(ROW, props.phone ? 'h-11 text-base' : 'h-9 text-sm', props.picked && !props.multi && 'bg-selected', !props.item.row && 'text-muted-foreground')"
      :aria-pressed="props.item.row ? props.picked : undefined"
      :aria-expanded="props.item.row ? undefined : props.open"
      :data-tree-row="true"
      :data-tree-key="props.item.key"
      :data-tree-parent="props.item.parentKey ?? undefined"
      :data-tree-open="props.open === undefined ? undefined : String(props.open)"
      :disabled="!!props.item.row?.disabled"
      :data-tree-disabled="props.item.row?.disabled ? true : undefined"
      @click="props.item.row ? emit('pick') : emit('toggle')"
    >
      <component
        :is="props.item.icon"
        class="size-5 shrink-0"
        :class="props.item.color && 'store-tint'"
        :style="tintStyle(props.item.color)"
        :data-store-color="props.item.color"
        aria-hidden="true"
      />
      <span class="min-w-0 flex-1 truncate" :class="props.item.row && 'font-medium'" :title="props.item.row?.fullName ?? props.item.name">
        <template v-for="(part, index) in parts" :key="index">
          <mark v-if="part.hit" class="rounded-[2px] bg-warning/25 text-inherit">{{ part.text }}</mark>
          <template v-else>{{ part.text }}</template>
        </template>
      </span>
      <span v-if="props.item.row?.note || props.item.row?.disabled" class="max-w-[45%] shrink truncate text-xs text-muted-foreground" data-tree-note>
        {{ props.item.row?.disabled ?? props.item.row?.note }}
      </span>
      <!-- money: plain — the balance is preformatted in `walletRow` (loyalty reads «N бонусов») -->
      <span v-if="props.item.row" class="shrink-0 text-sm tabular-nums">
        {{ props.item.row.balance }}
      </span>
      <TickBox v-if="props.multi && props.item.row" :on="props.picked" />
      <Check v-else-if="props.picked" class="size-4 shrink-0" aria-hidden="true" />
    </Button>
  </div>
</template>
