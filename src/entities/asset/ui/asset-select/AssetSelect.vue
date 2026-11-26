<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown } from 'lucide-vue-next'

import { assetKey } from '@/shared/lib/asset-ref'
import { Button } from '@/shared/ui/button'
import { PickerSheet } from '@/shared/ui/picker-sheet'

/**
 * One asset out of a fixed list (the assets a wallet holds), picked from a sheet on a phone and a popover on a
 * desktop (`PickerSheet`); `AssetInput` is the free search. `id` goes to the trigger.
 */
const props = defineProps<{ assets: AssetRef[]; id?: string; placeholder?: string }>()
const asset = defineModel<AssetRef | null>({ default: null })
const { t } = useI18n()

const open = ref(false)
const search = ref('')
const rows = computed(() => {
  const needle = search.value.trim().toLowerCase()
  const current = asset.value ? assetKey(asset.value) : ''
  return props.assets
    .map((entry) => ({ entry, key: assetKey(entry), picked: assetKey(entry) === current }))
    .filter((row) => !needle || row.entry.symbol.toLowerCase().includes(needle))
})

function pick(entry: AssetRef) {
  asset.value = entry
  open.value = false
  search.value = ''
}
</script>

<template>
  <PickerSheet
    v-model:open="open"
    v-model:search="search"
    overlay="asset-select"
    :title="props.placeholder ?? t('form.asset')"
    :search-label="t('assetPicker.search')"
  >
    <template #trigger>
      <Button
        :id="props.id"
        type="button"
        variant="outline"
        :class="['w-full justify-between gap-2 px-3 font-normal', !asset && 'text-muted-foreground']"
      >
        <span class="min-w-0 flex-1 truncate text-left">{{ asset?.symbol ?? props.placeholder ?? t('validation.pickAsset') }}</span>
        <ChevronDown class="size-4 shrink-0 text-muted-foreground" />
      </Button>
    </template>
    <p v-if="rows.length === 0" class="py-6 text-center text-sm text-muted-foreground">{{ t('assetPicker.none') }}</p>
    <Button
      v-for="row in rows"
      :key="row.key"
      type="button"
      variant="ghost"
      class="h-10 w-full justify-start px-1 text-left text-base"
      :aria-pressed="row.picked"
      :class="row.picked && 'bg-accent'"
      @click="pick(row.entry)"
    >
      {{ row.entry.symbol }}
    </Button>
  </PickerSheet>
</template>
