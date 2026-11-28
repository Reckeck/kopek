<script setup lang="ts">
import { computed, ref, useAttrs } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown, ChevronRight, CreditCard } from 'lucide-vue-next'

import { formatMoney } from '@/shared/lib/format'
import { storeIcon } from '@/shared/lib/store-icons'
import { useIsPhone } from '@/shared/lib/phone'
import { useSettingsStore } from '@/shared/store/settings'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { PickerSheet } from '@/shared/ui/picker-sheet'

import { checkedStores, toggleStore } from '../../lib/multi-scope'
import { walletRow } from '../../lib/wallet-option'
import { walletTreeGroups } from '../../lib/wallet-tree'
import StoreTreeList from './StoreTreeList.vue'

/** The line under the name of an `inline` trigger; a function gets the picked wallet's balance (`отдал · на счёте 52 000 ₽`). */
type StoreCaption = string | ((balance: string) => string)
type Variant = 'field' | 'plate' | 'inline' | 'chip' | 'row'

/**
 * A wallet picked from a bottom sheet on a phone (board 532847, the chosen one ticked), a popover under the trigger on a
 * desktop (`PickerSheet`): a search field, then the wallets grouped by
 * what the money is for under a sticky heading with the group's total, each group a tree (owner, 27.11): compact
 * rows with a bare icon, the name and the balance, a sub-account indented under its parent with only its own name,
 * each parent folding on its own, ↑ ↓ ← → on the keyboard (`StoreTreeList`). The desktop popover sizes itself to the
 * longest name up to a maximum, centred on the trigger. The trigger is an outline field (`field`), the muted
 * wallet plate of the quick form (`plate`, board 533927), or the bare wallet line inside an exchange
 * box with a caption under the name (`inline`, board 534325), or a round filter chip with a card mark
 * (`chip`, «Все счета» of the Operations list, board 438602), or a line of a settings card or of the filter with
 * its name on the left and the wallet with `›` on the right (`row`, the rule editor 485768, board 06 «Фильтр»). `id`,
 * `aria-*` and `class` go to the trigger.
 * `nodes` is a flat list: a sub-account is listed only when the caller passes it.
 * `emptyLabel` makes the pick optional: a first row with that label clears it.
 * A caller's own `#trigger` (one focusable element) replaces the button, e.g. a settings row.
 * `multiple` (the Operations filter, board 1084356): `v-model:scope` holds several wallets, every line has a tick box,
 * a tap ticks or unticks the wallet with its sub-accounts and the picker stays open; `emptyLabel` is «all».
 */
defineOptions({ inheritAttrs: false })
const props = withDefaults(
  defineProps<{
    nodes: StoreTreeNode[]
    invalid?: boolean
    placeholder?: string
    variant?: Variant
    caption?: StoreCaption
    emptyLabel?: string
    /** The name on the left of a `row`; the `placeholder` when not given. */
    rowLabel?: string
    /** Before a picked wallet's name on a `plate` («На счёт: Тинькофф · Карта», board 849569). */
    prefix?: string
    /** Several wallets through `v-model:scope` instead of one id. */
    multiple?: boolean
  }>(),
  { variant: 'field', placeholder: undefined, caption: undefined, emptyLabel: undefined, rowLabel: '', prefix: '', multiple: false },
)
const model = defineModel<string>({ default: '' })
const scope = defineModel<StoreScope>('scope', { default: () => ({ store_ids: [], include_children: true }) })
const attrs = useAttrs()
const { t } = useI18n()
const settings = useSettingsStore()

const open = ref(false)
const search = ref('')
const phone = useIsPhone()
/** From the trigger's width (at least 18rem) up to 30rem, as wide as the longest line needs. */
const POPOVER_WIDTH =
  'w-max min-w-[max(var(--reka-popover-trigger-width),18rem)] max-w-[min(30rem,var(--reka-popover-content-available-width))]'

const entries = computed(() =>
  props.nodes.map((node) => ({
    purpose: node.store.purpose,
    base: node.subtree_base,
    path: node.path,
    row: walletRow(node, t, settings.baseCurrency),
    kindIcon: storeIcon({ kind: node.store.kind, sub_type: null }),
  })),
)
/** One wallet: the picked one; several: the only one named, if one. */
const single = computed(() => (props.multiple ? (scope.value.store_ids.length === 1 ? scope.value.store_ids[0] : '') : model.value))
const current = computed(() => entries.value.find((entry) => entry.row.id === single.value)?.row)
const checked = computed(() => (props.multiple ? checkedStores(props.nodes, scope.value) : null))
/** What the list marks as picked: one id, or with several wallets `''` («all» ticked) and no single line otherwise. */
const listPicked = computed(() => (props.multiple ? (scope.value.store_ids.length ? null : '') : model.value))
const groups = computed(() =>
  walletTreeGroups(entries.value).map((group) => ({
    ...group,
    // money: plain — the total on the right of a group heading
    totalText: formatMoney(group.total, { currency: settings.baseCurrency }),
  })),
)

const captionText = computed(() =>
  typeof props.caption === 'function' ? (current.value ? props.caption(current.value.balance) : '') : (props.caption ?? ''),
)
const label = computed(() => {
  const name = props.variant === 'plate' || props.variant === 'inline' ? current.value?.fullName : current.value?.title
  if (props.prefix && props.variant === 'plate') return `${props.prefix} ${name ?? props.placeholder ?? t('quickAdd.pickStore')}`
  const many = props.multiple ? scope.value.store_ids.length : 0
  if (many > 1) return t('filter.storesCount', { n: many })
  return name ?? props.emptyLabel ?? props.placeholder ?? t('quickAdd.pickStore')
})
/** One trigger for every look, so the field is never swapped for another control (rule 17). */
const TRIGGER_CLASS: Record<Variant, string> = {
  field: 'w-full justify-between gap-2 px-3 font-normal',
  plate: 'h-13 w-full justify-start gap-3 rounded-xl bg-muted px-3.5 text-left font-normal hover:bg-muted/80',
  inline: 'h-auto min-w-0 justify-start gap-3 px-1 py-1 text-left font-normal',
  chip: 'h-9 min-w-0 gap-1.5 rounded-full border border-border bg-card px-3 font-medium text-foreground hover:bg-muted',
  row: 'h-auto min-h-11 w-full justify-between gap-3 rounded-none px-0 py-3 text-left font-normal hover:bg-transparent active:bg-transparent data-[state=open]:bg-transparent',
}
const INVALID_CLASS = { field: 'border-destructive', plate: 'ring-1 ring-destructive', inline: 'text-destructive', chip: 'border-destructive', row: 'text-destructive' }
const triggerClass = computed(() =>
  cn(
    TRIGGER_CLASS[props.variant],
    !current.value && props.variant !== 'chip' && props.variant !== 'row' && 'text-muted-foreground',
    props.invalid && INVALID_CLASS[props.variant],
    attrs.class as string,
  ),
)

function pick(id: string) {
  if (props.multiple) {
    scope.value = id ? toggleStore(props.nodes, scope.value, id) : { store_ids: [], include_children: true }
    return
  }
  model.value = id
  open.value = false
}
</script>

<template>
  <PickerSheet
    v-model:open="open"
    v-model:search="search"
    overlay="store-select"
    :title="props.placeholder ?? t('quickAdd.store')"
    :search-label="t('quickAdd.searchStore')"
    :width="POPOVER_WIDTH"
  >
    <template #trigger>
      <slot name="trigger">
        <Button
          type="button"
          :variant="props.variant === 'field' ? 'outline' : 'ghost'"
          v-bind="attrs"
          :data-wallet-plate="props.variant === 'plate' || undefined"
          :data-wallet-inline="props.variant === 'inline' || undefined"
          :aria-invalid="props.invalid || undefined"
          :class="triggerClass"
        >
          <template v-if="props.variant === 'row'">
            <span class="shrink-0 text-body text-muted-foreground">{{ props.rowLabel || props.placeholder }}</span>
            <span
              class="ml-auto min-w-0 truncate text-right text-body font-medium"
              :class="current || !props.rowLabel ? 'text-foreground' : 'text-muted-foreground'"
              data-store-row-value
            >
              {{ label }}
            </span>
            <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
          </template>
          <component :is="current.icon" v-else-if="current && props.variant !== 'field'" class="size-5 shrink-0 text-muted-foreground" />
          <CreditCard v-else-if="props.variant === 'chip'" class="size-5 shrink-0 text-muted-foreground" />
          <span v-if="props.variant === 'inline'" class="grid min-w-0">
            <span class="truncate text-sm font-medium">{{ label }}</span>
            <span v-if="captionText" class="truncate text-xs text-muted-foreground">{{ captionText }}</span>
          </span>
          <span v-else-if="props.variant !== 'row'" class="min-w-0 flex-1 truncate" :class="props.variant === 'plate' && current && 'text-base font-medium'">
            {{ label }}
          </span>
          <span v-if="current && props.variant === 'plate'" class="shrink-0 text-sm text-muted-foreground tabular-nums">
            {{ current.balance }}
          </span>
          <ChevronDown v-if="props.variant === 'field' || props.variant === 'plate'" class="size-4 shrink-0 text-muted-foreground" />
        </Button>
      </slot>
    </template>
    <StoreTreeList
      :groups="groups"
      :picked="listPicked"
      :checked="checked"
      :search="search"
      :empty-label="props.emptyLabel"
      :phone="phone"
      @pick="pick"
    />
  </PickerSheet>
</template>
