<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { useContacts } from '@/shared/api/queries'
import { Button } from '@/shared/ui/button'
import { InitialsAvatar } from '@/shared/ui/initials-avatar'
import { PickerSheet } from '@/shared/ui/picker-sheet'

import { FilterRow } from '../filter-row'

/** «Люди и продавцы» of the filter: the saved contacts in a sheet with a search; «Все» clears it. */
const contactId = defineModel<string | null>({ required: true })
const { t } = useI18n()
const open = ref(false)
const search = ref('')
const contacts = useContacts()

const options = computed(() => (contacts.data.value ?? []).filter((contact) => !contact.archived || contact.id === contactId.value))
const found = computed(() => {
  const needle = search.value.trim().toLowerCase()
  return needle ? options.value.filter((contact) => contact.name.toLowerCase().includes(needle)) : options.value
})
const value = computed(() => options.value.find((contact) => contact.id === contactId.value)?.name ?? t('filter.all'))

function pick(id: string | null) {
  contactId.value = id
  open.value = false
  search.value = ''
}
</script>

<template>
  <PickerSheet v-model:open="open" v-model:search="search" overlay="tx-filter-contact" :title="t('filter.people')" :search-label="t('filter.searchPeople')">
    <template #trigger><FilterRow :label="t('filter.people')" :value="value" data-filter-contact /></template>
    <Button
      type="button"
      variant="ghost"
      class="h-auto w-full justify-start px-1 py-2 text-left text-base"
      :class="contactId === null && 'bg-accent'"
      :aria-pressed="contactId === null"
      @click="pick(null)"
    >
      {{ t('filter.all') }}
    </Button>
    <Button
      v-for="contact in found"
      :key="contact.id"
      type="button"
      variant="ghost"
      class="h-auto w-full justify-start gap-3 px-1 py-2 text-left text-base font-medium"
      :class="contact.id === contactId && 'bg-accent'"
      :aria-pressed="contact.id === contactId"
      @click="pick(contact.id)"
    >
      <InitialsAvatar :name="contact.name" />
      <span class="truncate">{{ contact.name }}</span>
    </Button>
  </PickerSheet>
</template>
