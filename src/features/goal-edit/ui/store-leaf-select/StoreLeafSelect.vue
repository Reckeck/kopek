<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Search } from 'lucide-vue-next'

import { useResetAfterClose } from '@/shared/lib/close-reset'
import { useIsPhone } from '@/shared/lib/phone'
import { useSettingsStore } from '@/shared/store/settings'
import { Dialog } from '@/shared/ui/dialog'
import { Input } from '@/shared/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover'

import StoreLeafList from './StoreLeafList.vue'
import StoreLeafRow from './StoreLeafRow.vue'
import StoreLeafTrigger from './StoreLeafTrigger.vue'
import { leafGroups, pickedLeaf } from './store-leaf-select.lib'
import { Scroller } from '@/shared/ui/scroller'

/**
 * One wallet out of the tree (Full-New-Fixes 1): the lists of groups with the
 * sub-accounts under them, each wallet once, a search on top, the balance beside
 * the name. A group is a heading, never an answer; only a sub-account holds money.
 * On a phone the list is a bottom sheet, on a desktop a popover.
 */
const props = defineProps<{ nodes: StoreTreeNode[]; placeholder?: string; invalid?: boolean; id?: string; rowLabel?: string; required?: boolean }>()
const storeId = defineModel<string>({ default: '' })
// Two roots (the trigger and its sheet on a phone): a `class` from the form goes to the trigger, not nowhere.
defineOptions({ inheritAttrs: false })

const { t } = useI18n()
const settings = useSettingsStore()
const phone = useIsPhone()
const open = ref(false)
const search = ref('')
/** The closing list keeps what was typed while it slides away. */
useResetAfterClose(open, () => (search.value = ''))

const groups = computed(() => leafGroups(props.nodes, search.value))
const picked = computed(() => pickedLeaf(props.nodes, storeId.value))

/** The closed picker: an outline field, or with `rowLabel` a line of a form card (board 529064). */
const trigger = computed(() => (props.rowLabel ? StoreLeafRow : StoreLeafTrigger))
const triggerProps = computed(() => {
  const common = { id: props.id, picked: picked.value, placeholder: props.placeholder, invalid: props.invalid, open: open.value }
  return props.rowLabel ? { ...common, rowLabel: props.rowLabel, required: props.required } : { ...common, currency: settings.baseCurrency }
})

function pick(id: string) {
  storeId.value = id
  open.value = false
}
// check-ui-ignore interactive-states: the picker search is a text field whose ring is switched off inside a sheet: a field, not something that opens
</script>

<template>
  <!-- A phone gets a bottom sheet (the dialog turns into one), a desktop a popover under the field. -->
  <template v-if="phone">
    <component :is="trigger" v-bind="{ ...triggerProps, ...$attrs, onClick: () => (open = true) }" />
    <Dialog v-model:open="open" overlay="store-leaf" :title="props.placeholder ?? t('store.pickLeaf')">
      <div class="grid gap-3">
        <div class="relative">
          <Search class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input v-model="search" class="h-11 pl-9" :placeholder="t('store.findWallet')" :aria-label="t('store.findWallet')" />
        </div>
        <StoreLeafList :groups="groups" :picked="storeId" :currency="settings.baseCurrency" @pick="pick" />
      </div>
    </Dialog>
  </template>
  <Popover v-else v-model:open="open">
    <PopoverTrigger as-child>
      <component :is="trigger" v-bind="{ ...triggerProps, ...$attrs }" />
    </PopoverTrigger>
    <PopoverContent overlay="store-leaf" class="w-(--reka-popover-trigger-width) min-w-[min(16rem,calc(100vw-2rem))] p-0">
      <div class="relative border-b border-border">
        <Search class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input v-model="search" class="h-10 border-0 pl-9 shadow-none focus-visible:ring-0" :placeholder="t('store.findWallet')" :aria-label="t('store.findWallet')" />
      </div>
      <Scroller class="max-h-72 p-1">
        <StoreLeafList :groups="groups" :picked="storeId" :currency="settings.baseCurrency" @pick="pick" />
      </Scroller>
    </PopoverContent>
  </Popover>
</template>
