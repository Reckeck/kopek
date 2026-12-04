<script setup lang="ts">
import { type Component, computed, ref, useAttrs } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown, CreditCard } from 'lucide-vue-next'

import { formatMoney } from '@/shared/lib/format'
import { storeIcon } from '@/shared/lib/store-icons'
import { storeColorById, tintStyle } from '@/shared/lib/store-tint'
import { useIsPhone } from '@/shared/lib/phone'
import { useSettingsStore } from '@/shared/store/settings'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { PickerSheet } from '@/shared/ui/picker-sheet'
import { SettingRow } from '@/shared/ui/setting-row'

import { interactiveVariants } from '@/shared/ui/interactive'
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
 * A `#section` (given the typed `search` and `close`) adds a second part under the wallets, e.g. the people and companies
 * of a transfer's side (Q77): `walletsTitle` / `sectionTitle` head the two parts, and `other` is what the trigger shows
 * while something of that section is picked instead of a wallet.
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
    /** Before a picked wallet's name on a `plate` («На счёт: Тинькофф · Карта», board 849569) or a `chip` («Счёт: Т-Банк»). */
    prefix?: string
    /** Several wallets through `v-model:scope` instead of one id. */
    multiple?: boolean
    /** The sheet's title and the search field's label, when not the wallet's (a transfer side: «Куда»). */
    title?: string
    searchLabel?: string
    /** The heading over the wallets when a `#section` follows them («Мои счета»). */
    walletsTitle?: string
    /** The heading over the `#section` («Люди и компании»). */
    sectionTitle?: string
    /** Picked in the `#section` instead of a wallet: its name, round mark and a note on the right of a `plate`. */
    other?: { name: string; icon: Component; note?: string } | null
    /** Per wallet id: a note after the name, a reason it cannot be picked (shown disabled), a balance of its own. */
    marks?: Record<string, { note?: string; disabled?: string; balance?: string }>
    /** `true`: sections by purpose; the default is one tree in the order of `nodes` (owner, 30.11). */
    byPurpose?: boolean
    /** The desktop popover stays inside this element (a dialog's body) instead of the window. */
    boundary?: HTMLElement | null
  }>(),
  {
    variant: 'field',
    placeholder: undefined,
    caption: undefined,
    emptyLabel: undefined,
    rowLabel: '',
    prefix: '',
    multiple: false,
    other: null,
    marks: undefined,
    byPurpose: false,
    boundary: null,
  },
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
    row: { ...walletRow(node, t, settings.baseCurrency), ...props.marks?.[node.store.id] },
    kindIcon: storeIcon({ kind: node.store.kind, sub_type: null }),
    parentColor: storeColorById(node.store.parent_id) || undefined,
  })),
)
/** One wallet: the picked one; several: the only one named, if one. */
const single = computed(() => (props.multiple ? (scope.value.store_ids.length === 1 ? scope.value.store_ids[0] : '') : model.value))
const current = computed(() => entries.value.find((entry) => entry.row.id === single.value)?.row)
/** What the trigger draws: the picked wallet, or the `#section`'s pick. */
const shownPick = computed(() =>
  current.value
    ? { icon: current.value.icon, note: current.value.balance, color: current.value.color }
    : props.other
      ? { icon: props.other.icon, note: props.other.note ?? '', color: undefined }
      : null,
)
const checked = computed(() => (props.multiple ? checkedStores(props.nodes, scope.value) : null))
/** What the list marks as picked: one id, or with several wallets `''` («all» ticked) and no single line otherwise. */
const listPicked = computed(() => (props.multiple ? (scope.value.store_ids.length ? null : '') : model.value))
const groups = computed(() =>
  walletTreeGroups(entries.value, props.byPurpose).map((group) => ({
    ...group,
    // money: plain — the total on the right of a group heading
    totalText: formatMoney(group.total, { currency: settings.baseCurrency }),
  })),
)

const captionText = computed(() =>
  typeof props.caption === 'function' ? (current.value ? props.caption(current.value.balance) : '') : (props.caption ?? ''),
)
const label = computed(() => {
  const name = (props.variant === 'plate' || props.variant === 'inline' ? current.value?.fullName : current.value?.title) ?? props.other?.name
  if (props.prefix && props.variant === 'plate') return `${props.prefix} ${name ?? props.placeholder ?? t('quickAdd.pickStore')}`
  // A chip names the picked wallet with its prefix; nothing picked reads as the empty label alone («Любой счёт»).
  if (props.prefix && props.variant === 'chip' && name && !props.multiple) return `${props.prefix} ${name}`
  const many = props.multiple ? scope.value.store_ids.length : 0
  if (many > 1) return t('filter.storesCount', { n: many })
  return name ?? props.emptyLabel ?? props.placeholder ?? t('quickAdd.pickStore')
})
/** One trigger for every look, so the field is never swapped for another control (rule 17). */
const TRIGGER_VARIANT = { field: 'outline', plate: 'bare', inline: 'ghost', chip: 'bare', row: 'ghost' } as const
const TRIGGER_CLASS: Record<Variant, string> = {
  field: 'w-full justify-between gap-2 px-3 font-normal',
  plate: cn(interactiveVariants({ kind: 'card' }), 'h-13 w-full justify-start gap-3 rounded-xl bg-muted px-3.5 text-left font-normal'),
  inline: 'h-auto min-w-0 justify-start gap-3 px-1 py-1 text-left font-normal',
  chip: cn(interactiveVariants({ kind: 'card' }), 'h-9 min-w-0 gap-1.5 rounded-full border border-border bg-card px-3 font-medium text-foreground'),
  row: '',
}
const INVALID_CLASS = { field: 'border-destructive', plate: 'ring-1 ring-destructive', inline: 'text-destructive', chip: 'border-destructive', row: 'text-destructive' }
const triggerClass = computed(() =>
  cn(
    TRIGGER_CLASS[props.variant],
    !shownPick.value && props.variant !== 'chip' && props.variant !== 'row' && 'text-muted-foreground',
    props.invalid && INVALID_CLASS[props.variant],
    attrs.class as string,
  ),
)

/** A part's heading: above the purpose headings of the tree, in the foreground. */
const SECTION_TITLE = 'px-1.5 pt-3 pb-1 text-sm font-semibold text-foreground first:pt-1'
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
    :title="props.title ?? props.placeholder ?? t('quickAdd.store')"
    :search-label="props.searchLabel ?? t('quickAdd.searchStore')"
    :width="POPOVER_WIDTH"
    :boundary="props.boundary"
  >
    <template #trigger>
      <slot name="trigger">
        <SettingRow
          v-if="props.variant === 'row'"
          v-bind="attrs"
          :label="props.rowLabel || props.placeholder || ''"
          :value="label"
          :full="current?.fullName"
          :muted="!shownPick && Boolean(props.rowLabel)"
          :invalid="props.invalid"
        />
        <Button
          v-else
          type="button"
          :variant="TRIGGER_VARIANT[props.variant]"
          v-bind="attrs"
          :data-wallet-plate="props.variant === 'plate' || undefined"
          :data-wallet-inline="props.variant === 'inline' || undefined"
          :aria-invalid="props.invalid || undefined"
          :class="triggerClass"
        >
          <component
            :is="shownPick.icon"
            v-if="shownPick && props.variant !== 'field'"
            class="size-5 shrink-0"
            :class="shownPick.color ? 'store-tint' : 'text-muted-foreground'"
            :style="tintStyle(shownPick.color)"
            :data-store-color="shownPick.color"
          />
          <CreditCard v-else-if="props.variant === 'chip'" class="size-5 shrink-0 text-muted-foreground" />
          <span v-if="props.variant === 'inline'" class="grid min-w-0">
            <span class="truncate text-sm font-medium">{{ label }}</span>
            <span v-if="captionText" class="truncate text-xs text-muted-foreground">{{ captionText }}</span>
          </span>
          <span v-else class="min-w-0 flex-1 truncate" :class="props.variant === 'plate' && shownPick && 'text-base font-medium'">
            {{ label }}
          </span>
          <span v-if="shownPick && props.variant === 'plate'" class="shrink-0 text-sm text-muted-foreground tabular-nums">
            {{ shownPick.note }}
          </span>
          <ChevronDown v-if="props.variant === 'field' || props.variant === 'plate'" class="size-4 shrink-0 text-muted-foreground" />
        </Button>
      </slot>
    </template>
    <h3 v-if="$slots.section && props.walletsTitle" :class="SECTION_TITLE" data-picker-section="wallets">{{ props.walletsTitle }}</h3>
    <StoreTreeList
      :groups="groups"
      :picked="listPicked"
      :checked="checked"
      :search="search"
      :empty-label="props.emptyLabel"
      :phone="phone"
      @pick="pick"
    />
    <template v-if="$slots.section">
      <h3 v-if="props.sectionTitle" :class="SECTION_TITLE" data-picker-section="other">{{ props.sectionTitle }}</h3>
      <slot name="section" :search="search" :close="() => (open = false)" />
    </template>
  </PickerSheet>
</template>
