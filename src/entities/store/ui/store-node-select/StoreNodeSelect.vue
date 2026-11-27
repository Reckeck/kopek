<script setup lang="ts">
import { computed, ref, useAttrs } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, ChevronDown, ChevronRight, CreditCard, Wallet } from 'lucide-vue-next'

import { decimalAdd } from '@/shared/lib/decimal'
import { formatMoney } from '@/shared/lib/format'
import { useSettingsStore } from '@/shared/store/settings'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { PickerSheet } from '@/shared/ui/picker-sheet'
import { PickerAllRow } from '@/shared/ui/picker-all-row'

import { walletRow, type WalletRow } from '../../lib/wallet-option'

/** The line under the name of an `inline` trigger; a function gets the picked wallet's balance (`отдал · на счёте 52 000 ₽`). */
type StoreCaption = string | ((balance: string) => string)
type Variant = 'field' | 'plate' | 'inline' | 'chip' | 'row'

/**
 * A wallet picked from a bottom sheet on a phone (board 532847, the chosen one ticked), a popover under the trigger on a
 * desktop (`PickerSheet`): a search field, then the wallets grouped by
 * what the money is for, each group with its total, each row an icon circle, the name, the bound
 * asset under it and the balance on the right. The trigger is an outline field (`field`), the muted
 * wallet plate of the quick form (`plate`, board 533927), or the bare wallet line inside an exchange
 * box with a caption under the name (`inline`, board 534325), or a round filter chip with a card mark
 * (`chip`, «Все счета» of the Operations list, board 438602), or a line of a settings card or of the filter with
 * its name on the left and the wallet with `›` on the right (`row`, the rule editor 485768, board 06 «Фильтр»). `id`,
 * `aria-*` and `class` go to the trigger.
 * `nodes` is a flat list: a sub-account is listed only when the caller passes it.
 * `emptyLabel` makes the pick optional: a first row with that label clears it.
 * A caller's own `#trigger` (one focusable element) replaces the button, e.g. a settings row.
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
  }>(),
  { variant: 'field', placeholder: undefined, caption: undefined, emptyLabel: undefined, rowLabel: '', prefix: '' },
)
const model = defineModel<string>({ default: '' })
const attrs = useAttrs()
const { t } = useI18n()
const settings = useSettingsStore()

const PURPOSES: Purpose[] = ['everyday', 'savings', 'investment', 'transit']
const open = ref(false)
const search = ref('')

const entries = computed(() =>
  props.nodes.map((node) => ({
    purpose: node.store.purpose,
    base: node.subtree_base,
    row: walletRow(node, t, settings.baseCurrency),
  })),
)
const current = computed(() => entries.value.find((entry) => entry.row.id === model.value)?.row)
const groups = computed(() => {
  const needle = search.value.trim().toLowerCase()
  return PURPOSES.map((purpose) => {
    const inGroup = entries.value.filter((entry) => entry.purpose === purpose)
    const total = inGroup.reduce((sum, entry) => decimalAdd(sum, entry.base) ?? sum, '0')
    return {
      purpose,
      // money: plain — the total on the right of a group heading
      total: formatMoney(total, { currency: settings.baseCurrency }),
      rows: inGroup
        .filter((entry) => !needle || entry.row.haystack.includes(needle) || entry.row.title.toLowerCase().includes(needle))
        .map((entry): WalletRow => entry.row),
    }
  }).filter((group) => group.rows.length > 0)
})

const captionText = computed(() =>
  typeof props.caption === 'function' ? (current.value ? props.caption(current.value.balance) : '') : (props.caption ?? ''),
)
const label = computed(() => {
  const name = props.variant === 'plate' || props.variant === 'inline' ? current.value?.fullName : current.value?.title
  if (props.prefix && props.variant === 'plate') return `${props.prefix} ${name ?? props.placeholder ?? t('quickAdd.pickStore')}`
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
    <PickerAllRow v-if="props.emptyLabel" :label="props.emptyLabel" :active="model === ''" :icon="Wallet" @pick="pick('')" />
    <p v-if="groups.length === 0" class="py-6 text-center text-sm text-muted-foreground">{{ t('quickAdd.noStore') }}</p>
    <!-- money: plain — each group's total in its heading is preformatted in `groups` -->
    <section v-for="group in groups" :key="group.purpose" class="grid gap-1 pb-2">
      <h3 class="flex justify-between gap-2 px-1 pt-2 text-xs font-medium text-muted-foreground">
        <span>{{ t(`purpose.${group.purpose}`) }}</span>
        <span class="tabular-nums">{{ group.total }}</span>
      </h3>
      <Button
        v-for="row in group.rows"
        :key="row.id"
        type="button"
        variant="ghost"
        class="h-auto justify-start gap-3 px-1 py-2 text-left"
        :aria-pressed="row.id === model"
        :class="row.id === model && 'bg-accent'"
        @click="pick(row.id)"
      >
        <span class="grid size-10 shrink-0 place-items-center rounded-full bg-muted [&_svg]:size-5">
          <component :is="row.icon" :style="row.color ? { color: row.color } : undefined" />
        </span>
        <span class="grid min-w-0 flex-1">
          <span class="truncate text-base font-medium">{{ row.fullName }}</span>
          <span v-if="row.subtitle" class="truncate text-xs font-normal text-muted-foreground">{{ row.subtitle }}</span>
        </span>
        <span class="shrink-0 text-sm font-semibold tabular-nums">{{ row.balance }}</span>
        <Check v-if="row.id === model" class="size-4 shrink-0" aria-hidden="true" />
      </Button>
    </section>
  </PickerSheet>
</template>
