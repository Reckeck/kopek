<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus, UserPlus, X } from 'lucide-vue-next'

import { useContacts } from '@/shared/api/queries'
import { Button } from '@/shared/ui/button'
import { InitialsAvatar } from '@/shared/ui/initials-avatar'
import { PickerSheet } from '@/shared/ui/picker-sheet'

import type { PeopleDraft } from '../model/use-new-event'

/**
 * «Участники» (boards 850259, 1011619): ink pills — «Вы» first and fixed, then the people with a «×», a guest marked
 * «· гость» — and «+ Добавить» (dashed) that picks a contact or, by the typed name, adds a guest. «Новое событие» fills a
 * draft with it; an open event applies each add and remove at once (`PeopleDraft`).
 */
const props = defineProps<{ draft: PeopleDraft }>()
const { t } = useI18n()
const open = ref(false)
const search = ref('')
const contacts = useContacts()

const found = computed(() => {
  const taken = new Set(props.draft.people.value.map((person) => person.contactId))
  const needle = search.value.trim().toLowerCase()
  return (contacts.data.value ?? [])
    .filter((contact) => !contact.archived && !taken.has(contact.id))
    .filter((contact) => !needle || contact.name.toLowerCase().includes(needle))
})
function pickContact(contact: Contact) {
  props.draft.addContact(contact)
  open.value = false
}
function pickGuest() {
  props.draft.addGuest(search.value)
  open.value = false
}
const CHIP = 'inline-flex h-9 items-center gap-1 rounded-full bg-primary pl-3 text-sm font-medium text-primary-foreground'
</script>

<template>
  <div class="flex flex-wrap gap-2" data-event-people>
    <span :class="[CHIP, 'pr-3']" data-event-person="me">{{ t('eventScreen.you') }}</span>
    <span v-for="person in props.draft.people.value" :key="person.id" :class="[CHIP, 'pr-1']" :data-event-person="person.id">
      {{ person.name }}<template v-if="!person.contactId"> · {{ t('eventScreen.new.guest') }}</template>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        class="rounded-full text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground"
        :aria-label="t('eventScreen.new.remove', { name: person.name })"
        @click="props.draft.remove(person.id)"
      >
        <X class="size-4" />
      </Button>
    </span>
    <PickerSheet v-model:open="open" v-model:search="search" overlay="event-people" :title="t('eventScreen.new.addPerson')" :search-label="t('eventScreen.new.searchPerson')">
      <template #trigger>
        <Button type="button" variant="outline" class="h-9 gap-1.5 rounded-full border-dashed bg-card px-3 text-sm font-normal" data-event-person-add>
          <Plus class="size-4" />{{ t('eventScreen.new.add') }}
        </Button>
      </template>
      <Button
        v-if="search.trim()"
        type="button"
        variant="ghost"
        class="h-auto w-full justify-start gap-3 px-1 py-2 text-left text-base font-medium"
        data-event-guest
        @click="pickGuest"
      >
        <UserPlus class="size-5 shrink-0 text-muted-foreground" />
        <span class="min-w-0 truncate">{{ t('eventScreen.new.addGuest', { name: search.trim() }) }}</span>
      </Button>
      <p v-if="!found.length && !search.trim()" class="py-6 text-center text-sm text-muted-foreground">{{ t('eventScreen.new.noContacts') }}</p>
      <Button
        v-for="contact in found"
        :key="contact.id"
        type="button"
        variant="ghost"
        class="h-auto w-full justify-start gap-3 px-1 py-2 text-left text-base font-medium"
        :data-event-contact="contact.id"
        @click="pickContact(contact)"
      >
        <InitialsAvatar :name="contact.name" size="sm" />
        <span class="min-w-0 truncate">{{ contact.name }}</span>
      </Button>
    </PickerSheet>
  </div>
</template>
