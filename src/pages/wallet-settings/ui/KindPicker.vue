<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { Button } from '@/shared/ui/button'
import { PickerSheet } from '@/shared/ui/picker-sheet'

/** The new kind of an account (board Picker 1097003); the trigger is the caller's row. */
const props = defineProps<{ current: StoreKind }>()
const model = defineModel<string>({ default: '' })
const { t } = useI18n()

const KINDS: StoreKind[] = ['cash', 'bank', 'crypto', 'exchange', 'property', 'liability']
const open = ref(false)
const search = ref('')
const options = computed(() => {
  const needle = search.value.trim().toLowerCase()
  return KINDS.filter((kind) => kind !== props.current)
    .map((kind) => ({ kind, title: t(`stores.kind.${kind}`) }))
    .filter((option) => !needle || option.title.toLowerCase().includes(needle))
})

function pick(kind: StoreKind) {
  model.value = kind
  open.value = false
  search.value = ''
}
</script>

<template>
  <PickerSheet
    v-model:open="open"
    v-model:search="search"
    overlay="account-kind"
    :title="t('accountSettings.change.kindPick')"
    :search-label="t('accountSettings.search')"
  >
    <template #trigger><slot /></template>
    <Button
      v-for="option in options"
      :key="option.kind"
      type="button"
      variant="ghost"
      class="h-auto w-full justify-start px-1 py-2 text-left text-base font-medium"
      :aria-pressed="option.kind === model"
      :class="option.kind === model && 'bg-accent'"
      @click="pick(option.kind)"
    >
      {{ option.title }}
    </Button>
  </PickerSheet>
</template>
