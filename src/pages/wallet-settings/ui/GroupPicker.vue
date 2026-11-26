<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { Button } from '@/shared/ui/button'
import { PickerSheet } from '@/shared/ui/picker-sheet'

import { storeUpdateInput, useStoreUpdate } from '../model/use-store-edit'
import SettingsRow from './SettingsRow.vue'

/**
 * «Группа» of board 1025421: the row opens the picker of what the money is for (the board Picker,
 * 1097003); a pick saves the account's `purpose` at once.
 */
const props = defineProps<{ store: Store; value: string; fixed: boolean }>()
const { t } = useI18n()
const update = useStoreUpdate()

const PURPOSES: Purpose[] = ['everyday', 'savings', 'investment', 'transit']
const open = ref(false)
const search = ref('')
const options = computed(() => {
  const needle = search.value.trim().toLowerCase()
  return PURPOSES.map((purpose) => ({ purpose, title: t(`purpose.${purpose}`), hint: t(`purpose.${purpose}Hint`) })).filter(
    (option) => !needle || option.title.toLowerCase().includes(needle),
  )
})

function pick(purpose: Purpose) {
  open.value = false
  search.value = ''
  if (purpose !== props.store.purpose) update.mutate(storeUpdateInput(props.store, { purpose }))
}
</script>

<template>
  <SettingsRow v-if="props.fixed" :label="t('accountSettings.group')" :value="props.value" fixed :title="t('accountSettings.groupFixed')" />
  <PickerSheet
    v-else
    v-model:open="open"
    v-model:search="search"
    overlay="account-group"
    :title="t('accountSettings.group')"
    :search-label="t('accountSettings.search')"
  >
    <template #trigger>
      <SettingsRow :label="t('accountSettings.group')" :value="props.value" />
    </template>
    <Button
      v-for="option in options"
      :key="option.purpose"
      type="button"
      variant="ghost"
      class="h-auto w-full justify-start px-1 py-2 text-left"
      :aria-pressed="option.purpose === props.store.purpose"
      :class="option.purpose === props.store.purpose && 'bg-accent'"
      @click="pick(option.purpose)"
    >
      <span class="grid min-w-0 flex-1">
        <span class="truncate text-base font-medium">{{ option.title }}</span>
        <span class="truncate text-xs font-normal text-muted-foreground">{{ option.hint }}</span>
      </span>
    </Button>
  </PickerSheet>
</template>
